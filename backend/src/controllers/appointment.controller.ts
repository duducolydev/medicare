import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import fs from 'fs';
import path from 'path';
import { Appointment } from '../models/appointment.model';
import { AppError } from '../middlewares/error.middleware';
import { Patient } from '../models/patient.model';
import { Doctor } from '../models/doctor.model';
import { Settings } from '../models/settings.model';
import { sendAppointmentConfirmation, sendTeleconsultLink } from '../services/email.service';
import { pushNotif, pushToRoles } from '../services/notification.service';
import { addSSEClient, removeSSEClient, emitToPatient } from '../services/sse.service';
import { assertPatientAlive } from '../services/patient-death.service';

/** Pour un compte patient : _id de son dossier patient (null pour les autres rôles). */
async function ownPatientId(req: Request): Promise<string | null> {
  if (req.user!.role !== 'patient') return null;
  const pat = await Patient.findOne({ user: req.user!.id }).select('_id');
  if (!pat) throw new AppError('Profil patient introuvable.', 404);
  return (pat._id as any).toString();
}

/** Un patient n'accède qu'à ses propres rendez-vous. */
async function assertPatientOwns(req: Request, appointment: { patient: unknown }): Promise<void> {
  const own = await ownPatientId(req);
  if (!own) return;
  const apptPatient = (appointment.patient as any)?._id?.toString() ?? String(appointment.patient);
  if (apptPatient !== own) throw new AppError('Accès non autorisé.', 403);
}

/** Un médecin ne modifie que ses propres rendez-vous. */
async function assertDoctorOwns(req: Request, appointment: { doctor: unknown }): Promise<void> {
  if (req.user!.role !== 'doctor') return;
  const doc = await Doctor.findOne({ user: req.user!.id }).select('_id');
  const apptDoctor = (appointment.doctor as any)?._id?.toString() ?? String(appointment.doctor);
  if (!doc || apptDoctor !== (doc._id as any).toString())
    throw new AppError('Vous ne pouvez modifier que vos propres rendez-vous.', 403);
}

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
    // Un patient ne voit que ses propres rendez-vous, quel que soit le filtre demandé
    const own = await ownPatientId(req);
    if (own) filter.patient = own;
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
    await assertPatientOwns(req, appointment);
    res.json({ appointment });
  } catch (err) { next(err); }
};

export const createAppointment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const data = { ...req.body };
    // Un patient ne réserve que pour lui-même et ne fixe pas le statut
    const own = await ownPatientId(req);
    if (own) {
      data.patient = own;
      delete data.status; delete data.cancelledBy; delete data.cancelledReason;
    }
    await assertPatientAlive(data.patient, 'La prise de rendez-vous');
    const appointment = await Appointment.create(data);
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

        const docName = `Dr. ${docUser?.firstName ?? ''} ${docUser?.lastName ?? ''}`.trim();

        await sendAppointmentConfirmation({
          to:         patUser.email,
          firstName:  patUser.firstName,
          lastName:   patUser.lastName,
          clinicName: settings?.structureName ?? 'MediCare 360',
          date:       appointment.date,
          startTime:  appointment.startTime,
          endTime:    appointment.endTime,
          doctorName: docName,
          motif:      appointment.motif,
          type:       appointment.type,
          fee:        appointment.fee,
          currency:   settings?.currency ?? 'FCFA',
        });

        // Notification in-app au médecin
        const docRecord = await Doctor.findById(typeof docDoc === 'object' ? docDoc._id : docDoc);
        if (docRecord?.user) {
          pushNotif(
            docRecord.user.toString(),
            'appointment_new',
            'Nouveau rendez-vous',
            `${patUser.firstName} ${patUser.lastName} — ${appointment.startTime} le ${appointment.date.toLocaleDateString('fr-FR')}`,
            '/agenda',
          ).catch(() => {});
        }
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
    await assertDoctorOwns(req, appointment);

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
    const existing = await Appointment.findById(req.params.id).select('patient doctor status');
    if (!existing) throw new AppError('Rendez-vous introuvable.', 404);
    // Patient : uniquement ses RDV ; médecin : uniquement les siens
    await assertPatientOwns(req, existing);
    await assertDoctorOwns(req, existing);
    if (existing.status === 'completed') throw new AppError('Un rendez-vous terminé ne peut pas être annulé.', 400);

    const appointment = await Appointment.findByIdAndUpdate(
      req.params.id,
      { status: 'cancelled', cancelledBy: req.user!.role, cancelledReason: req.body.reason },
      { new: true }
    );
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
    const period = String(req.query.period ?? '7d');
    const honored_statuses = { $in: ['confirmed', 'completed'] };
    const count = (range: object, extra?: object) =>
      Appointment.countDocuments({ date: range, ...extra });

    let stats: { label: string; total: number; honored: number }[] = [];

    if (period === '30d') {
      // 5 semaines glissantes
      const base = new Date(); base.setHours(0, 0, 0, 0); base.setDate(base.getDate() - 29);
      for (let w = 0; w < 5; w++) {
        const from = new Date(base); from.setDate(from.getDate() + w * 7);
        const to   = new Date(from); to.setDate(to.getDate() + 7);
        const range = { $gte: from, $lt: to };
        const [total, honored] = await Promise.all([count(range), count(range, { status: honored_statuses })]);
        const d1 = from.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
        const d2 = new Date(to.getTime() - 86400000).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
        stats.push({ label: `${d1}–${d2}`, total, honored });
      }
    } else if (period === '90d') {
      // 3 mois calendaires
      const now = new Date();
      for (let m = 2; m >= 0; m--) {
        const from = new Date(now.getFullYear(), now.getMonth() - m, 1);
        const to   = new Date(now.getFullYear(), now.getMonth() - m + 1, 1);
        const range = { $gte: from, $lt: to };
        const [total, honored] = await Promise.all([count(range), count(range, { status: honored_statuses })]);
        stats.push({ label: from.toLocaleDateString('fr-FR', { month: 'short' }), total, honored });
      }
    } else {
      // 7d (défaut) — 7 jours, granularité journalière
      const today = new Date(); today.setHours(0, 0, 0, 0);
      stats = await Promise.all(
        Array.from({ length: 7 }, (_, i) => {
          const day  = new Date(today); day.setDate(day.getDate() - (6 - i));
          const to   = new Date(day);   to.setDate(to.getDate() + 1);
          const range = { $gte: day, $lt: to };
          return Promise.all([count(range), count(range, { status: honored_statuses })])
            .then(([total, honored]) => ({
              label: day.toLocaleDateString('fr-FR', { weekday: 'short' }),
              total, honored,
            }));
        })
      );
    }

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

    const roomSuffix = `MediCare360-${(appointment._id as any).toString().slice(-8).toUpperCase()}`;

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

    const cfg = getJaaSConfig();
    const joinUrl = cfg
      ? (() => {
          const room     = `${cfg.appId}/${roomSuffix}`;
          const patToken = buildJaaSToken({
            ...cfg, room, moderator: false, lobbyBypass: true,
            name:   `${patUser.firstName} ${patUser.lastName}`,
            userId: (patientFull as any)?._id?.toString() ?? '',
            email:  patUser.email,
          });
          return `https://8x8.vc/${room}?jwt=${patToken}`;
        })()
      : `https://meet.jit.si/${roomSuffix}`;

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

// ── Jitsi JWT — helper partagé ────────────────────────────────────────────────

function buildJaaSToken(opts: {
  appId: string; keyId: string; privateKey: string;
  room: string; moderator: boolean; lobbyBypass?: boolean;
  name: string; userId: string; email: string;
}): string {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    aud: 'jitsi', iss: 'chat', sub: opts.appId,
    room: '*', iat: now, exp: now + 3600, nbf: now - 10,
    context: {
      features: {
        livestreaming: false, recording: false, transcription: false, 'outbound-call': false,
        ...(opts.lobbyBypass ? { 'lobby-bypass': true } : {}),
      },
      user: {
        'hidden-from-recorder': false,
        moderator: opts.moderator,
        name:   opts.name,
        id:     opts.userId,
        avatar: '',
        email:  opts.email,
      },
    },
  };
  return jwt.sign(payload, opts.privateKey, {
    algorithm: 'RS256',
    header: { kid: `${opts.appId}/${opts.keyId}`, typ: 'JWT', alg: 'RS256' },
  } as any);
}

function getJaaSConfig(): { appId: string; keyId: string; privateKey: string } | null {
  const appId   = process.env.JAAS_APP_ID           ?? '';
  const keyId   = process.env.JAAS_API_KEY_ID       ?? '';
  const keyFile = process.env.JAAS_PRIVATE_KEY_FILE ?? '';
  if (!appId || !keyId || !keyFile) return null;
  const privateKey = fs.readFileSync(path.resolve(__dirname, '../../', keyFile), 'utf8');
  return { appId, keyId, privateKey };
}

// ── Jitsi JWT — token modérateur pour la téléconsultation ─────────────────────
// GET /appointments/:id/jitsi-token

export const getJitsiToken = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const appt = await Appointment.findById(req.params.id).populate({
      path: 'doctor',
      populate: { path: 'user', select: 'firstName lastName email' },
    });
    if (!appt) throw new AppError('Rendez-vous introuvable.', 404);

    const cfg = getJaaSConfig();
    if (!cfg) throw new AppError('JaaS non configuré.', 500);

    const roomSuffix = `MediCare360-${(appt._id as any).toString().slice(-8).toUpperCase()}`;
    const room       = `${cfg.appId}/${roomSuffix}`;
    const docUser    = (appt.doctor as any)?.user;

    const token = buildJaaSToken({
      ...cfg, room, moderator: true,
      name:   docUser ? `Dr. ${docUser.firstName} ${docUser.lastName}` : 'Médecin',
      userId: (docUser as any)?._id?.toString() ?? '',
      email:  docUser?.email ?? '',
    });

    res.json({ token, room, domain: '8x8.vc' });
  } catch (err) { next(err); }
};

// ── Jitsi JWT — token invité pour le patient ──────────────────────────────────
// GET /appointments/:id/patient-jitsi-token

export const getPatientJitsiToken = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const appt = await Appointment.findById(req.params.id).populate({
      path: 'patient',
      populate: { path: 'user', select: 'firstName lastName email' },
    });
    if (!appt) throw new AppError('Rendez-vous introuvable.', 404);

    // Patients can only fetch the token for their own appointment
    if (req.user!.role === 'patient') {
      const { Patient: PatModel } = await import('../models/patient.model');
      const patRec = await PatModel.findOne({ user: req.user!.id });
      const apptPatientId = (appt.patient as any)?._id?.toString() ?? appt.patient.toString();
      if (!patRec || patRec._id.toString() !== apptPatientId)
        throw new AppError('Accès non autorisé.', 403);
    }

    const cfg = getJaaSConfig();
    if (!cfg) throw new AppError('JaaS non configuré.', 500);

    const roomSuffix = `MediCare360-${(appt._id as any).toString().slice(-8).toUpperCase()}`;
    const room       = `${cfg.appId}/${roomSuffix}`;
    const patUser    = (appt.patient as any)?.user;

    const token = buildJaaSToken({
      ...cfg, room, moderator: false, lobbyBypass: true,
      name:   patUser ? `${patUser.firstName} ${patUser.lastName}` : 'Patient',
      userId: (patUser as any)?._id?.toString() ?? '',
      email:  patUser?.email ?? '',
    });

    const url = `https://8x8.vc/${room}?jwt=${token}`;
    res.json({ token, room, domain: '8x8.vc', url });
  } catch (err) { next(err); }
};

// ── SSE — flux de statuts en temps réel ───────────────────────────────────────
// GET /appointments/events?patientId=:id
// Le token est validé par le middleware authenticate ; patientId permet le routage.

export const getAppointmentEvents = async (req: Request, res: Response): Promise<void> => {
  // Un patient ne peut s'abonner qu'à ses propres événements
  let patientId: string;
  try {
    patientId = (await ownPatientId(req)) ?? String(req.query.patientId ?? req.user!.id);
  } catch {
    res.status(404).json({ message: 'Profil patient introuvable.' });
    return;
  }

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
