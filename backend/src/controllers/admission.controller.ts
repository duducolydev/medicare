import { Request, Response, NextFunction } from 'express';
import { Admission } from '../models/admission.model';
import { Room }      from '../models/room.model';
import { assignBed, freeBed, assertBedAvailable } from './room.controller';
import { AppError }  from '../middlewares/error.middleware';
import { pushToRoles } from '../services/notification.service';
import { assertPatientAlive } from '../services/patient-death.service';

const POPULATE = [
  { path: 'patient', populate: { path: 'user', select: 'firstName lastName avatar' } },
  { path: 'doctor',  populate: { path: 'user', select: 'firstName lastName' } },
  { path: 'department', select: 'name code icon floor' },
  { path: 'roomRef',    select: 'number floor type status dailyRate' },
  { path: 'createdBy',  select: 'firstName lastName role' },
];

// ── Stats ─────────────────────────────────────────────────────────────────────

export const getAdmissionStats = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today); tomorrow.setDate(today.getDate() + 1);

    const [byStatus, todayDischarges] = await Promise.all([
      Admission.aggregate([
        { $match: { status: { $ne: 'discharged' } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Admission.countDocuments({ status: 'discharged', dischargeDate: { $gte: today, $lt: tomorrow } }),
    ]);

    const counts = { admitted: 0, 'in-care': 0 };
    for (const b of byStatus) counts[b._id as keyof typeof counts] = b.count;

    const allActive = await Admission.find({ status: { $ne: 'discharged' } }, 'admissionDate');
    let avgDays = 0;
    if (allActive.length > 0) {
      const total = allActive.reduce((sum, a) => sum + (Date.now() - new Date(a.admissionDate).getTime()), 0);
      avgDays = Math.round(total / allActive.length / 86_400_000 * 10) / 10;
    }

    res.json({
      admitted:       counts['admitted'],
      inCare:         counts['in-care'],
      dischargedToday: todayDischarges,
      totalActive:    counts['admitted'] + counts['in-care'],
      avgStayDays:    avgDays,
    });
  } catch (err) { next(err); }
};

// ── Liste ─────────────────────────────────────────────────────────────────────

export const getAdmissions = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { status, department, doctor, search, dateFrom, dateTo, page = 1, limit = 50 } = req.query;

    const filter: Record<string, unknown> = {};
    if (req.query.patient) filter.patient = req.query.patient;
    if (status)     filter.status     = status;
    if (department) filter.department = department;
    if (doctor)     filter.doctor     = doctor;

    if (dateFrom || dateTo) {
      const range: Record<string, Date> = {};
      if (dateFrom) range.$gte = new Date(String(dateFrom));
      if (dateTo)   { const d = new Date(String(dateTo)); d.setHours(23, 59, 59, 999); range.$lte = d; }
      filter.admissionDate = range;
    }

    const skip = (Number(page) - 1) * Number(limit);
    let query  = Admission.find(filter).populate(POPULATE as any).sort({ admissionDate: -1 });

    if (search) {
      const admissions = await Admission.find(filter).populate(POPULATE as any).sort({ admissionDate: -1 });
      const q = String(search).toLowerCase();
      const filtered = admissions.filter(a => {
        const p = a.patient as any;
        const name = `${p?.user?.firstName ?? ''} ${p?.user?.lastName ?? ''}`.toLowerCase();
        return name.includes(q) || (a.motif ?? '').toLowerCase().includes(q) || (a.room ?? '').toLowerCase().includes(q);
      });
      res.json({ admissions: filtered, total: filtered.length });
      return;
    }

    const [admissions, total] = await Promise.all([
      query.skip(skip).limit(Number(limit)),
      Admission.countDocuments(filter),
    ]);

    res.json({ admissions, total });
  } catch (err) { next(err); }
};

// ── Créer une admission ───────────────────────────────────────────────────────

export const createAdmission = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { patient, doctor, department, room, motif, admissionSource, vitals, notes, admissionDate,
            roomRef, bedNumber } = req.body;
    if (!patient)    throw new AppError('Le patient est requis.', 400);
    if (!doctor)     throw new AppError('Le médecin référent est requis.', 400);
    if (!department) throw new AppError('Le service est requis.', 400);
    if (!motif?.trim()) throw new AppError('Le motif d\'hospitalisation est requis.', 400);

    await assertPatientAlive(patient, 'Une hospitalisation');

    const existing = await Admission.findOne({ patient, status: { $ne: 'discharged' } });
    if (existing) throw new AppError('Ce patient est déjà hospitalisé.', 409);

    // Contrôler la disponibilité du lit AVANT de créer l'admission : sinon, un lit
    // indisponible laissait une admission orpheline et tout nouvel essai était
    // refusé avec « patient déjà hospitalisé ».
    if (roomRef) await assertBedAvailable(roomRef, bedNumber);

    const admission = await Admission.create({
      patient, doctor, department,
      room:            room?.trim() || undefined,
      roomRef:         roomRef || undefined,
      motif:           motif.trim(),
      admissionSource: admissionSource || 'direct',
      vitals:          vitals || undefined,
      notes:           notes?.trim() || undefined,
      admissionDate:   admissionDate ? new Date(admissionDate) : new Date(),
      createdBy:       req.user!.id,
    });

    if (roomRef) {
      try {
        const { bedNumber: assignedBed, room: roomDoc } = await assignBed(roomRef, admission._id, bedNumber);
        admission.bedNumber = assignedBed;
        admission.room      = `${roomDoc.number} — Lit ${assignedBed}`;
        await admission.save();
      } catch (err) {
        // Lit pris entre-temps : retirer l'admission pour ne pas bloquer le patient
        await admission.deleteOne();
        throw err;
      }
    }

    const populated = await Admission.findById(admission._id).populate(POPULATE as any);
    const p = (populated!.patient as any).user;

    pushToRoles(
      ['admin', 'staff'],
      'admission_new',
      `Nouvelle hospitalisation — ${p?.firstName} ${p?.lastName}`,
      `Motif : ${motif.trim()} · ${admissionSource || 'Admission directe'}`,
      '/hospitalisation',
    ).catch(() => {});

    res.status(201).json({ admission: populated });
  } catch (err) { next(err); }
};

// ── Mettre à jour ─────────────────────────────────────────────────────────────

export const updateAdmission = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const admission = await Admission.findById(req.params.id);
    if (!admission) throw new AppError('Admission introuvable.', 404);
    if (admission.status === 'discharged') throw new AppError('Impossible de modifier une admission clôturée.', 400);

    const { room, vitals, notes, doctor, department, status, roomRef: newRoomRef, bedNumber: newBed } = req.body;

    if (notes      !== undefined) admission.notes      = notes?.trim()  || undefined;
    if (vitals     !== undefined) admission.vitals     = vitals;
    if (doctor     !== undefined) admission.doctor     = doctor;
    if (department !== undefined) admission.department = department;

    if (status === 'in-care' && admission.status === 'admitted') {
      admission.status = 'in-care';
    }

    // Changement de chambre / lit
    const roomRefChanged = newRoomRef !== undefined && String(newRoomRef) !== String(admission.roomRef ?? '');
    if (roomRefChanged) {
      // Libérer l'ancien lit
      if (admission.roomRef) await freeBed(admission.roomRef, admission._id);

      if (newRoomRef) {
        const { bedNumber: assignedBed, room: roomDoc } = await assignBed(newRoomRef, admission._id, newBed);
        admission.roomRef   = newRoomRef;
        admission.bedNumber = assignedBed;
        admission.room      = `${roomDoc.number} — Lit ${assignedBed}`;
      } else {
        admission.roomRef   = undefined;
        admission.bedNumber = undefined;
        admission.room      = undefined;
      }
    } else if (room !== undefined) {
      // Mise à jour textuelle seule (rare)
      admission.room = room?.trim() || undefined;
    }

    await admission.save();
    const populated = await Admission.findById(admission._id).populate(POPULATE as any);
    res.json({ admission: populated });
  } catch (err) { next(err); }
};

// ── Sortie ────────────────────────────────────────────────────────────────────

export const dischargeAdmission = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const admission = await Admission.findById(req.params.id);
    if (!admission) throw new AppError('Admission introuvable.', 404);
    if (admission.status === 'discharged') throw new AppError('Patient déjà sorti.', 400);

    const { diagnosis, dischargeNotes, dischargeDate } = req.body;
    if (!diagnosis?.trim()) throw new AppError('Le diagnostic de sortie est requis.', 400);

    admission.status         = 'discharged';
    admission.diagnosis      = diagnosis.trim();
    admission.dischargeNotes = dischargeNotes?.trim() || undefined;
    admission.dischargeDate  = dischargeDate ? new Date(dischargeDate) : new Date();

    // Libérer le lit
    if (admission.roomRef) {
      await freeBed(admission.roomRef, admission._id);
    }

    await admission.save();
    const populated = await Admission.findById(admission._id).populate(POPULATE as any);
    res.json({ admission: populated });
  } catch (err) { next(err); }
};

// ── Supprimer ─────────────────────────────────────────────────────────────────

export const deleteAdmission = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const admission = await Admission.findById(req.params.id);
    if (!admission) throw new AppError('Admission introuvable.', 404);

    // Libérer le lit : sans cela, il restait occupé par une admission inexistante
    if (admission.roomRef) await freeBed(admission.roomRef, admission._id);

    await admission.deleteOne();
    res.json({ message: 'Admission supprimée.' });
  } catch (err) { next(err); }
};
