import { Request, Response, NextFunction } from 'express';
import { nextSequence, maxExistingSeq } from '../models/counter.model';
import { LabTest }    from '../models/lab-test.model';
import { LabRequest } from '../models/lab-request.model';
import { Doctor }     from '../models/doctor.model';
import { Patient }    from '../models/patient.model';
import { AppError }   from '../middlewares/error.middleware';
import { pushNotif, pushToRoles } from '../services/notification.service';

// ── Populate helpers ──────────────────────────────────────────────────────────

const REQUEST_POPULATE = [
  { path: 'patient',     select: 'patientId user', populate: { path: 'user', select: 'firstName lastName email' } },
  { path: 'doctor',      select: 'specialty user', populate: { path: 'user', select: 'firstName lastName' } },
  { path: 'requestedBy', select: 'firstName lastName role' },
  { path: 'tests.test' },
];

// ── Catalogue ─────────────────────────────────────────────────────────────────
// GET /lab/tests

export const getLabTests = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { search, category, includeInactive } = req.query;
    const filter: Record<string, unknown> = {};
    if (!includeInactive || includeInactive === 'false') filter.isActive = true;
    if (category) filter.category = category;
    if (search) {
      const re = new RegExp(String(search), 'i');
      filter.$or = [{ name: re }, { code: re }, { description: re }];
    }
    const tests = await LabTest.find(filter).sort({ category: 1, name: 1 });
    res.json({ tests });
  } catch (err) { next(err); }
};

// POST /lab/tests  (admin only)

export const createLabTest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const test = await LabTest.create(req.body);
    res.status(201).json({ test });
  } catch (err) { next(err); }
};

// PATCH /lab/tests/:id  (admin only)

export const updateLabTest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const test = await LabTest.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!test) throw new AppError('Analyse introuvable.', 404);
    res.json({ test });
  } catch (err) { next(err); }
};

// DELETE /lab/tests/:id  (admin only — soft delete)

export const deleteLabTest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const test = await LabTest.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true });
    if (!test) throw new AppError('Analyse introuvable.', 404);
    res.json({ message: 'Analyse désactivée.' });
  } catch (err) { next(err); }
};

// DELETE /lab/tests/:id/permanent  (admin only — hard delete)

export const permanentDeleteLabTest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const count = await LabRequest.countDocuments({ 'tests.test': req.params.id });
    if (count > 0) {
      res.status(409).json({
        message: `Impossible de supprimer : cette analyse est référencée dans ${count} demande${count > 1 ? 's' : ''}. Désactivez-la plutôt.`,
      });
      return;
    }
    const test = await LabTest.findByIdAndDelete(req.params.id);
    if (!test) throw new AppError('Analyse introuvable.', 404);
    res.json({ message: 'Analyse supprimée définitivement.' });
  } catch (err) { next(err); }
};

// ── Demandes ──────────────────────────────────────────────────────────────────

async function nextRequestNumber(): Promise<string> {
  const year   = new Date().getFullYear();
  const prefix = `REQ-${year}-`;
  return nextSequence('lab-request:' + year, prefix, 4, () => maxExistingSeq(LabRequest, 'requestNumber', prefix));
}

// GET /lab/requests

export const getLabRequests = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { patient, doctor, status, urgency, dateFrom, dateTo, page = 1, limit = 30 } = req.query;
    const filter: Record<string, unknown> = {};

    if (req.user!.role === 'doctor') {
      const doc = await Doctor.findOne({ user: req.user!.id });
      if (doc) filter.doctor = doc._id;
    } else {
      if (patient) filter.patient = patient;
      if (doctor)  filter.doctor  = doctor;
    }

    if (status)  filter.status  = status;
    if (urgency) filter.urgency = urgency;

    if (dateFrom || dateTo) {
      const range: Record<string, Date> = {};
      if (dateFrom) range.$gte = new Date(String(dateFrom));
      if (dateTo)   { const d = new Date(String(dateTo)); d.setHours(23, 59, 59, 999); range.$lte = d; }
      filter.createdAt = range;
    }

    const skip = (Number(page) - 1) * Number(limit);
    const [requests, total] = await Promise.all([
      LabRequest.find(filter)
        .populate(REQUEST_POPULATE as any)
        .sort({ createdAt: -1 })
        .skip(skip).limit(Number(limit)),
      LabRequest.countDocuments(filter),
    ]);

    res.json({ requests, total, page: Number(page), totalPages: Math.ceil(total / Number(limit)) });
  } catch (err) { next(err); }
};

// POST /lab/requests

export const createLabRequest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { patientId, doctorId, consultationId, emergencyId, urgency, clinicalInfo, testIds, notes } = req.body;

    if (!patientId || !doctorId || !Array.isArray(testIds) || testIds.length === 0) {
      throw new AppError('Patient, médecin et au moins une analyse sont requis.', 400);
    }

    const requestNumber = await nextRequestNumber();
    const tests = (testIds as string[]).map((id: string) => ({ test: id, status: 'pending' }));

    const created = await LabRequest.create({
      requestNumber,
      patient:      patientId,
      doctor:       doctorId,
      consultation: consultationId  || undefined,
      emergency:    emergencyId     || undefined,
      urgency:      urgency         || 'routine',
      clinicalInfo: clinicalInfo    || undefined,
      tests,
      notes:        notes           || undefined,
      requestedBy:  req.user!.id,
    });

    const populated = await LabRequest.findById(created._id).populate(REQUEST_POPULATE as any);
    res.status(201).json({ request: populated });
  } catch (err) { next(err); }
};

// GET /lab/requests/:id

export const getLabRequestById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const request = await LabRequest.findById(req.params.id).populate(REQUEST_POPULATE as any);
    if (!request) throw new AppError('Demande introuvable.', 404);
    res.json({ request });
  } catch (err) { next(err); }
};

// PATCH /lab/requests/:id  — mise à jour statut / notes

export const updateLabRequest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { status, notes } = req.body;
    const update: Record<string, unknown> = {};

    if (status !== undefined) update.status = status;
    if (notes  !== undefined) update.notes  = notes;

    if (status === 'sample-collected') update.sampleCollectedAt = new Date();
    if (status === 'completed')        update.completedAt       = new Date();

    const request = await LabRequest.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true })
      .populate(REQUEST_POPULATE as any);
    if (!request) throw new AppError('Demande introuvable.', 404);
    res.json({ request });
  } catch (err) { next(err); }
};

// POST /lab/requests/:id/results  — saisie des résultats

export const saveTestResults = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { results } = req.body as {
      results: {
        testIndex:    number;
        value:        string;
        numericValue?: number;
        isAbnormal:   boolean;
        flag?:        string;
        comment?:     string;
      }[];
    };

    const labReq = await LabRequest.findById(req.params.id);
    if (!labReq) throw new AppError('Demande introuvable.', 404);
    if (labReq.status === 'cancelled') throw new AppError('Cette demande est annulée.', 400);

    for (const r of results) {
      const item = labReq.tests[r.testIndex];
      if (!item) continue;
      (item as any).result = {
        value:        r.value,
        numericValue: r.numericValue,
        isAbnormal:   r.isAbnormal,
        flag:         r.flag,
        comment:      r.comment,
        enteredBy:    req.user!.id,
        enteredAt:    new Date(),
      };
      item.status = 'completed';
    }

    const allDone = labReq.tests.every(t => t.status === 'completed');
    if (allDone) {
      labReq.status = 'completed';
      labReq.completedAt = new Date();
    } else if (labReq.status === 'requested' || labReq.status === 'sample-collected') {
      labReq.status = 'in-progress';
    }

    await labReq.save();

    const populated = await LabRequest.findById(labReq._id).populate(REQUEST_POPULATE as any);

    if (allDone) {
      const testNames = (populated as any)?.tests?.map((t: any) => t.test?.name).filter(Boolean).join(', ') ?? 'analyses';
      const patUser   = (populated as any)?.patient?.user;
      if (patUser?._id) {
        pushNotif(
          patUser._id.toString(),
          'lab_result',
          'Résultats d\'analyses disponibles',
          `Vos résultats sont prêts : ${testNames}`,
          '/portal',                     // le patient n'a accès qu'à son portail
        ).catch(() => {});
      }
      // Prévenir le médecin prescripteur plutôt que tout le personnel :
      // le nom du patient ne doit pas circuler au-delà des soignants concernés
      const prescriberUserId = (populated as any)?.doctor?.user?._id
        ?? (populated as any)?.doctor?.user;
      if (prescriberUserId) {
        pushNotif(
          prescriberUserId.toString(),
          'lab_result',
          'Résultats d\'analyses disponibles',
          `${testNames} — ${patUser?.firstName ?? ''} ${patUser?.lastName ?? ''}`.trim(),
          '/laboratoire',
        ).catch(() => {});
      }
      // Celui qui a saisi la demande (secrétaire, infirmier…), s'il est distinct
      const requesterId = (populated as any)?.requestedBy?._id?.toString();
      if (requesterId && requesterId !== prescriberUserId?.toString() && requesterId !== req.user!.id) {
        pushNotif(
          requesterId,
          'lab_result',
          'Résultats d\'analyses saisis',
          `${testNames} — ${patUser?.firstName ?? ''} ${patUser?.lastName ?? ''}`.trim(),
          '/laboratoire',
        ).catch(() => {});
      }
    }

    res.json({ request: populated });
  } catch (err) { next(err); }
};

// GET /lab/patient/:patientId — historique patient

export const getPatientLabHistory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { patientId } = req.params;

    if (req.user!.role === 'patient') {
      const pat = await Patient.findOne({ user: req.user!.id });
      if (!pat || (pat._id as any).toString() !== patientId) {
        throw new AppError('Accès refusé.', 403);
      }
    }

    const requests = await LabRequest.find({ patient: patientId })
      .populate(REQUEST_POPULATE as any)
      .sort({ createdAt: -1 });

    res.json({ requests });
  } catch (err) { next(err); }
};

// DELETE /lab/requests/:id — annuler (admin only)

export const cancelLabRequest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const request = await LabRequest.findById(req.params.id);
    if (!request) throw new AppError('Demande introuvable.', 404);
    if (request.status === 'completed') throw new AppError('Une demande complétée ne peut pas être annulée.', 400);
    await LabRequest.findByIdAndUpdate(req.params.id, { status: 'cancelled' });
    res.json({ message: 'Demande annulée.' });
  } catch (err) { next(err); }
};
