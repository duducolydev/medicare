import { Request, Response, NextFunction } from 'express';
import { Appointment } from '../models/appointment.model';
import { AppError } from '../middlewares/error.middleware';
import { Patient } from '../models/patient.model';
import { Doctor } from '../models/doctor.model';
import { Settings } from '../models/settings.model';
import { sendAppointmentConfirmation, sendTeleconsultLink } from '../services/email.service';
import { addSSEClient, removeSSEClient, emitToPatient } from '../services/sse.service';

const populateOptions = [
  { path: 'patient', populate: { path: 'user', select: 'firstName lastName phone' } },
  { path: 'doctor', populate: { path: 'user', select: 'firstName lastName' } },
  { path: 'department', select: 'name code' },
];

export const getAppointments = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { date, dateFrom, dateTo, doctor, patient, status, myAppointments, page = 1, limit = 20 } = req.query;
    const skip = (Number(page) - 1) * Number(limit);
    const filter: Record<string, unknown> = {};
    if (dateFrom || dateTo) {
      const range: Record<string, Date> = {};
      if (dateFrom) { const d = new Date(String(dateFrom)); d.setHours(0, 0, 0, 0);    range.$gte = d; }
      if (dateTo)   { const d = new Date(String(dateTo));   d.setHours(23, 59, 59, 999); range.$lte = d; }
      filter.date = range;
    } else if (date) {
      const d = new Date(String(date));
      filter.date = { $gte: new Date(d.setHours(0, 0, 0, 0)), $lt: new Date(d.setHours(23, 59, 59, 999)) };
    }
    if (doctor) filter.doctor = doctor;
    if (patient) filter.patient = patient;
    if (status) filter.status = status;
    if (myAppointments === 'true' && req.user!.role === 'doctor') {
      const { Doctor } = await import('../models/doctor.model');
      const doc = await Doctor.findOne({ user: req.user!.id });
      if (doc) filter.doctor = doc._id;
    }
    const [appointments, total] = await Promise.all([
      Appointment.find(filter).populate(populateOptions).sort({ date: 1, startTime: 1 }).skip(skip).limit(Number(limit)),
      Appointment.countDocuments(filter),
    ]);
    res.json({ appointments, total, page: Number(page), totalPages: Math.ceil(total / Number(limit)) });
  } catch (err) { next(err); }
};

export const getAppointmentById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const appointment = await Appointment.findById(req.params.id).populate(populateOptions);
    if (!appointment) throw new AppError('Rendez-vous introuvable.', 404);
    res.json({ appointment });
  } catch (err) { next(err); }
};

export const createAppointment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const appointment = await Appointment.create(req.body);
    await appointment.populate(populateOptions);
    res.status(201).json({ appointment });

    // Envoi asynchrone de la confirmation email (non bloquant pour la réponse)
    setImmediate(async () => {
      try {
        const appt = appointment as any;
        const patDoc  = appt.patient;
        const docDoc  = appt.doctor;
        if (!patDoc?.user?.email) return;

        const [patientFull, doctorFull, settings] = await Promise.all([
          Patient.findById(typeof patDoc === 'object' ? patDoc._id : patDoc).populate('user', 'firstName lastName email'),
          Doctor.findById(typeof docDoc === 'object' ? docDoc._id : docDoc).populate('user', 'firstName lastName'),
          Settings.findOne(),
        ]);

        const patUser = (patientFull?.user as any);
        const docUser = (doctorFull?.user as any);
        if (!patUser?.email) return;

        await sendAppointmentConfirmation({
          to:         patUser.email,
          firstName:  patUser.firstName,
          lastName:   patUser.lastName,
          clinicName: settings?.structureName ?? 'MediCare 360',
          date:       appointment.date,
          startTime:  appointment.startTime,
          endTime:    appointment.endTime,
          doctorName: `Dr. ${docUser?.firstName ?? ''} ${docUser?.lastName ?? ''}`.trim(),
          motif:      appointment.motif,
          type:       appointment.type,
          fee:        appointment.fee,
          currency:   settings?.currency ?? 'FCFA',
        });
      } catch (e) {
        console.error('[Email] Erreur confirmation RDV:', e);
      }
    });
  } catch (err) { next(err); }
};

export const updateAppointment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const appointment = await Appointment.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!appointment) throw new AppError('Rendez-vous introuvable.', 404);
    res.json({ appointment });
  } catch (err) { next(err); }
};

export const updateAppointmentStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { status, cancelledReason } = req.body;
    const allowed = ['pending', 'confirmed', 'completed', 'cancelled', 'no-show'];
    if (!allowed.includes(status)) throw new AppError('Statut invalide.', 400);

    const appointment = await Appointment.findById(req.params.id).populate(populateOptions);
    if (!appointment) throw new AppError('Rendez-vous introuvable.', 404);

    // Le médecin ne peut modifier que ses propres RDV
    if (req.user!.role === 'doctor') {
      const { Doctor } = await import('../models/doctor.model');
      const doc = await Doctor.findOne({ user: req.user!.id });
      if (!doc || (appointment.doctor as any)._id.toString() !== (doc._id as any).toString())
        throw new AppError('Vous ne pouvez modifier que vos propres rendez-vous.', 403);
    }

    appointment.set({ status, ...(cancelledReason ? { cancelledReason } : {}) });
    await appointment.save();
    await appointment.populate(populateOptions);
    res.json({ appointment });

    // Émettre l'événement SSE au patient concerné
    setImmediate(() => {
      try {
        const patientDoc = appointment.patient as any;
        const patientUserId = patientDoc?.user?._id?.toString() ?? patientDoc?.user?.toString();
        const patientMongoId = patientDoc?._id?.toString() ?? appointment.patient.toString();
        if (patientUserId || patientMongoId) {
          const payload = {
            appointmentId: (appointment._id as any).toString(),
            status,
            cancelledReason: cancelledReason ?? null,
            updatedAt: new Date().toISOString(),
          };
          emitToPatient(patientMongoId, 'appointment_status', payload);
          if (patientUserId && patientUserId !== patientMongoId)
            emitToPatient(patientUserId, 'appointment_status', payload);
        }
      } catch { /* non bloquant */ }
    });
  } catch (err) { next(err); }
};

export const cancelAppointment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const appointment = await Appointment.findByIdAndUpdate(
      req.params.id,
      { status: 'cancelled', cancelledBy: req.user!.role, cancelledReason: req.body.reason },
      { new: true }
    );
    if (!appointment) throw new AppError('Rendez-vous introuvable.', 404);
    res.json({ appointment });
  } catch (err) { next(err); }
};

export const getTodayStats = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const base = req.query.date ? new Date(String(req.query.date)) : new Date();
    const start = new Date(base); start.setHours(0, 0, 0, 0);
    const end   = new Date(start); end.setDate(end.getDate() + 1);
    const range = { $gte: start, $lt: end };
    const [total, confirmed, completed, cancelled, revenue] = await Promise.all([
      Appointment.countDocuments({ date: range }),
      Appointment.countDocuments({ date: range, status: 'confirmed' }),
      Appointment.countDocuments({ date: range, status: 'completed' }),
      Appointment.countDocuments({ date: range, status: 'cancelled' }),
      Appointment.aggregate([{ $match: { date: range, paymentStatus: 'paid' } }, { $group: { _id: null, total: { $sum: '$fee' } } }]),
    ]);
    res.json({ total, confirmed, completed, cancelled, revenue: revenue[0]?.total || 0 });
  } catch (err) { next(err); }
};

export const getWeeklyStats = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const stats = await Promise.all(
      Array.from({ length: 7 }, (_, i) => {
        const day  = new Date(today); day.setDate(day.getDate() - (6 - i));
        const next = new Date(day);   next.setDate(next.getDate() + 1);
        const range = { $gte: day, $lt: next };
        return Promise.all([
          Appointment.countDocuments({ date: range }),
          Appointment.countDocuments({ date: range, status: { $in: ['confirmed', 'completed'] } }),
        ]).then(([total, honored]) => ({
          label: day.toLocaleDateString('fr-FR', { weekday: 'short' }),
          date:  day.toISOString().split('T')[0],
          total,
          honored,
        }));
      })
    );
    res.json({ stats });
  } catch (err) { next(err); }
};

// ── Envoi du lien de téléconsultation par email ───────────────────────────────
// POST /appointments/:id/send-teleconsult

export const sendTeleconsultLinkEmail = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const appointment = await Appointment.findById(req.params.id).populate(populateOptions);
    if (!appointment) throw new AppError('Rendez-vous introuvable.', 404);
    if (appointment.type !== 'teleconsultation')
      throw new AppError('Ce rendez-vous n\'est pas une téléconsultation.', 400);

    const roomId  = `MediCare360-${(appointment._id as any).toString().slice(-8).toUpperCase()}`;
    const joinUrl = `https://meet.jit.si/${roomId}`;

    const patDoc  = appointment.patient as any;
    const docDoc  = appointment.doctor  as any;

    const [settings, patientFull, doctorFull] = await Promise.all([
      Settings.findOne(),
      Patient.findById(patDoc._id ?? patDoc).populate('user', 'firstName lastName email'),
      Doctor.findById(docDoc._id ?? docDoc).populate('user', 'firstName lastName'),
    ]);

    const patUser = (patientFull?.user as any);
    const docUser = (doctorFull?.user as any);
    if (!patUser?.email) throw new AppError('Email patient introuvable.', 404);

    await sendTeleconsultLink({
      to:         patUser.email,
      firstName:  patUser.firstName,
      lastName:   patUser.lastName,
      clinicName: settings?.structureName ?? 'MediCare 360',
      date:       appointment.date,
      startTime:  appointment.startTime,
      endTime:    appointment.endTime,
      doctorName: `Dr. ${docUser?.firstName ?? ''} ${docUser?.lastName ?? ''}`.trim(),
      motif:      appointment.motif,
      joinUrl,
    });

    res.json({ message: 'Lien envoyé avec succès.', joinUrl });
  } catch (err) { next(err); }
};

// ── SSE — flux de statuts en temps réel ───────────────────────────────────────
// GET /appointments/events?patientId=:id
// Le token est validé par le middleware authenticate ; patientId permet le routage.

export const getAppointmentEvents = (req: Request, res: Response): void => {
  const patientId = String(req.query.patientId ?? req.user!.id);

  res.setHeader('Content-Type',  'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection',    'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  // Message de bienvenue
  res.write(`event: connected\ndata: ${JSON.stringify({ patientId })}\n\n`);

  // Heartbeat toutes les 25s pour garder la connexion vivante
  const hb = setInterval(() => { try { res.write(': heartbeat\n\n'); } catch { clearInterval(hb); } }, 25_000);

  addSSEClient(patientId, res);

  req.on('close', () => {
    clearInterval(hb);
    removeSSEClient(patientId, res);
  });
};
