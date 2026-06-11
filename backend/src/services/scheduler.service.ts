import cron from 'node-cron';
import { Appointment } from '../models/appointment.model';
import { Patient } from '../models/patient.model';
import { Doctor } from '../models/doctor.model';
import { Settings } from '../models/settings.model';
import { sendAppointmentReminder } from './email.service';

// Tourne toutes les heures à H:00
// Fenêtre de détection : RDV dont la date est dans 23h–25h (centré sur 24h)
export function startReminderScheduler(): void {
  cron.schedule('0 * * * *', async () => {
    try {
      const now   = new Date();
      const from  = new Date(now.getTime() + 23 * 60 * 60 * 1000);
      const to    = new Date(now.getTime() + 25 * 60 * 60 * 1000);

      const appointments = await Appointment.find({
        date:         { $gte: from, $lte: to },
        status:       { $in: ['pending', 'confirmed'] },
        reminderSent: { $ne: true },
      })
        .populate({ path: 'patient', populate: { path: 'user', select: 'firstName lastName email' } })
        .populate({ path: 'doctor',  populate: { path: 'user', select: 'firstName lastName' } });

      if (appointments.length === 0) return;

      const settings = await Settings.findOne();
      const clinicName = settings?.structureName ?? 'MediCare 360';
      const currency   = settings?.currency ?? 'FCFA';

      for (const appt of appointments) {
        try {
          const patDoc  = appt.patient as any;
          const docDoc  = appt.doctor  as any;
          const patUser = patDoc?.user;
          const docUser = docDoc?.user;

          if (!patUser?.email) continue;

          await sendAppointmentReminder({
            to:         patUser.email,
            firstName:  patUser.firstName,
            lastName:   patUser.lastName,
            clinicName,
            date:       appt.date,
            startTime:  appt.startTime,
            endTime:    appt.endTime,
            doctorName: `Dr. ${docUser?.firstName ?? ''} ${docUser?.lastName ?? ''}`.trim(),
            motif:      appt.motif,
            type:       appt.type,
            fee:        appt.fee,
            currency,
          });

          await Appointment.findByIdAndUpdate(appt._id, { reminderSent: true });
        } catch (err) {
          console.error(`[Scheduler] Erreur rappel RDV ${appt._id}:`, err);
        }
      }

      console.log(`[Scheduler] ${appointments.length} rappel(s) envoyé(s)`);
    } catch (err) {
      console.error('[Scheduler] Erreur cron rappels:', err);
    }
  });

  console.log('[Scheduler] Cron rappels 24h démarré (toutes les heures)');
}
