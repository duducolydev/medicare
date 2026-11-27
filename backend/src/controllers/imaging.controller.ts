import fs from 'fs';
import { nextSequence, maxExistingSeq } from '../models/counter.model';
import path from 'path';
import { Request, Response, NextFunction } from 'express';
import { ImagingExamType } from '../models/imaging-exam-type.model';
import { ImagingRequest }  from '../models/imaging-request.model';
import { Doctor }          from '../models/doctor.model';
import { Patient }         from '../models/patient.model';
import { AppError }        from '../middlewares/error.middleware';
import { pushNotif, pushToRoles } from '../services/notification.service';
import { IMAGING_DIR }     from '../middlewares/upload.middleware';

// ── Populate helpers ──────────────────────────────────────────────────────────

const REQUEST_POPULATE = [
  { path: 'patient',     select: 'patientId user', populate: { path: 'user', select: 'firstName lastName email' } },
  { path: 'doctor',      select: 'specialty user', populate: { path: 'user', select: 'firstName lastName' } },
  { path: 'requestedBy', select: 'firstName lastName role' },
  { path: 'exams.examType' },
  { path: 'exams.images.uploadedBy', select: 'firstName lastName' },
  { path: 'exams.report.enteredBy',  select: 'firstName lastName' },
];

// ── Catalogue ─────────────────────────────────────────────────────────────────
// GET /imaging/exam-types

export const getExamTypes = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { search, category, includeInactive } = req.query;
    const filter: Record<string, unknown> = {};
    if (!includeInactive || includeInactive === 'false') filter.isActive = true;
    if (category) filter.category = category;
    if (search) {
      const re = new RegExp(String(search), 'i');
      filter.$or = [{ name: re }, { code: re }, { description: re }, { bodyPart: re }];
    }
    const examTypes = await ImagingExamType.find(filter).sort({ category: 1, name: 1 });
    res.json({ examTypes });
  } catch (err) { next(err); }
};

// POST /imaging/exam-types  (admin only)

export const createExamType = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const examType = await ImagingExamType.create(req.body);
    res.status(201).json({ examType });
  } catch (err) { next(err); }
};

// PATCH /imaging/exam-types/:id  (admin only)

export const updateExamType = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const examType = await ImagingExamType.findByIdAndUpdate(
      req.params.id, req.body, { new: true, runValidators: true }
    );
    if (!examType) throw new AppError('Type d\'examen introuvable.', 404);
    res.json({ examType });
  } catch (err) { next(err); }
};

// DELETE /imaging/exam-types/:id  (admin only — soft delete)

export const deleteExamType = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const examType = await ImagingExamType.findByIdAndUpdate(
      req.params.id, { isActive: false }, { new: true }
    );
    if (!examType) throw new AppError('Type d\'examen introuvable.', 404);
    res.json({ message: 'Examen désactivé.' });
  } catch (err) { next(err); }
};

// ── Demandes ──────────────────────────────────────────────────────────────────

async function nextRequestNumber(): Promise<string> {
  const year   = new Date().getFullYear();
  const prefix = `IMG-${year}-`;
  return nextSequence('imaging:' + year, prefix, 4, () => maxExistingSeq(ImagingRequest, 'requestNumber', prefix));
}

// GET /imaging/requests

export const getRequests = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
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
      ImagingRequest.find(filter)
        .populate(REQUEST_POPULATE as never)
        .sort({ createdAt: -1 })
        .skip(skip).limit(Number(limit)),
      ImagingRequest.countDocuments(filter),
    ]);

    res.json({ requests, total, page: Number(page), totalPages: Math.ceil(total / Number(limit)) });
  } catch (err) { next(err); }
};

// POST /imaging/requests

export const createRequest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { patientId, doctorId, consultationId, emergencyId, urgency, clinicalInfo, examTypeIds, notes } = req.body;

    if (!patientId || !doctorId || !Array.isArray(examTypeIds) || examTypeIds.length === 0) {
      throw new AppError('Patient, médecin et au moins un examen sont requis.', 400);
    }

    const requestNumber = await nextRequestNumber();
    const exams = (examTypeIds as string[]).map((id: string) => ({
      examType: id, status: 'pending', images: [],
    }));

    const created = await ImagingRequest.create({
      requestNumber,
      patient:      patientId,
      doctor:       doctorId,
      consultation: consultationId || undefined,
      emergency:    emergencyId    || undefined,
      urgency:      urgency        || 'routine',
      clinicalInfo: clinicalInfo   || undefined,
      exams,
      notes:        notes          || undefined,
      requestedBy:  req.user!.id,
    });

    await pushToRoles(
      ['admin', 'staff'],
      'imaging_new',
      'Nouvelle demande d\'imagerie',
      `${requestNumber} — ${urgency === 'stat' ? '🔴 STAT' : urgency === 'urgent' ? '🟠 Urgent' : 'Routine'}`,
      '/imagerie',
    );

    const populated = await ImagingRequest.findById(created._id).populate(REQUEST_POPULATE as never);
    res.status(201).json({ request: populated });
  } catch (err) { next(err); }
};

// GET /imaging/requests/:id

export const getRequest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const request = await ImagingRequest.findById(req.params.id).populate(REQUEST_POPULATE as never);
    if (!request) throw new AppError('Demande introuvable.', 404);
    res.json({ request });
  } catch (err) { next(err); }
};

// PATCH /imaging/requests/:id/status

export const updateStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { status, scheduledAt } = req.body;
    const allowed: string[] = ['requested','scheduled','in-progress','completed','cancelled'];
    if (!allowed.includes(status)) throw new AppError('Statut invalide.', 400);

    const update: Record<string, unknown> = { status };
    if (status === 'scheduled' && scheduledAt) update.scheduledAt = new Date(scheduledAt);
    if (status === 'completed') update.completedAt = new Date();

    const request = await ImagingRequest.findByIdAndUpdate(
      req.params.id, update, { new: true }
    ).populate(REQUEST_POPULATE as never);
    if (!request) throw new AppError('Demande introuvable.', 404);

    if (status === 'completed') {
      // requestedBy est peuplé (REQUEST_POPULATE) : prendre son _id, pas l'objet
      await pushNotif(
        ((request.requestedBy as any)?._id ?? request.requestedBy).toString(),
        'imaging_done',
        'Imagerie terminée',
        `La demande ${request.requestNumber} est prête.`,
        '/imagerie',
      );
    }

    res.json({ request });
  } catch (err) { next(err); }
};

// POST /imaging/requests/:id/exams/:examId/images  (multipart upload)

export const uploadExamImage = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.file) throw new AppError('Aucun fichier fourni.', 400);

    const request = await ImagingRequest.findById(req.params.id);
    if (!request) throw new AppError('Demande introuvable.', 404);

    const exam = (request.exams as never[]).find(
      (e: { _id: { toString: () => string } }) => e._id.toString() === req.params.examId
    ) as { images: { url: string; filename: string; uploadedAt: Date; uploadedBy: unknown }[] } | undefined;

    if (!exam) throw new AppError('Examen introuvable dans la demande.', 404);

    const fileUrl = `/uploads/imaging/${req.file.filename}`;
    exam.images.push({
      url:        fileUrl,
      filename:   req.file.originalname,
      uploadedAt: new Date(),
      uploadedBy: req.user!.id,
    });

    await request.save();
    const populated = await ImagingRequest.findById(request._id).populate(REQUEST_POPULATE as never);
    res.json({ request: populated });
  } catch (err) { next(err); }
};

// DELETE /imaging/requests/:id/exams/:examId/images/:imageIndex

export const deleteExamImage = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const request = await ImagingRequest.findById(req.params.id);
    if (!request) throw new AppError('Demande introuvable.', 404);

    const exam = (request.exams as never[]).find(
      (e: { _id: { toString: () => string } }) => e._id.toString() === req.params.examId
    ) as { images: { url: string }[] } | undefined;

    if (!exam) throw new AppError('Examen introuvable.', 404);

    const idx = Number(req.params.imageIndex);
    const image = exam.images[idx];
    if (!image) throw new AppError('Image introuvable.', 404);

    const filepath = path.join(IMAGING_DIR, path.basename(image.url));
    if (fs.existsSync(filepath)) fs.unlinkSync(filepath);

    exam.images.splice(idx, 1);
    await request.save();
    const populated = await ImagingRequest.findById(request._id).populate(REQUEST_POPULATE as never);
    res.json({ request: populated });
  } catch (err) { next(err); }
};

// PATCH /imaging/requests/:id/exams/:examId/report

export const saveReport = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { text, impression } = req.body;
    if (!text || !text.trim()) throw new AppError('Le texte du compte-rendu est requis.', 400);

    const request = await ImagingRequest.findById(req.params.id);
    if (!request) throw new AppError('Demande introuvable.', 404);

    const exam = (request.exams as never[]).find(
      (e: { _id: { toString: () => string } }) => e._id.toString() === req.params.examId
    ) as { status: string; report: unknown } | undefined;

    if (!exam) throw new AppError('Examen introuvable.', 404);

    exam.report = {
      text:      text.trim(),
      impression: impression?.trim() || undefined,
      enteredBy: req.user!.id,
      enteredAt: new Date(),
    };
    exam.status = 'completed';

    const allDone = (request.exams as { status: string }[]).every(e => e.status === 'completed');
    if (allDone) {
      request.status      = 'completed';
      request.completedAt = new Date();
      await pushNotif(
        ((request.requestedBy as any)?._id ?? request.requestedBy).toString(),
        'imaging_report',
        'Compte-rendu disponible',
        `Le compte-rendu de la demande ${request.requestNumber} est disponible.`,
        '/imagerie',
      );
    }

    await request.save();
    const populated = await ImagingRequest.findById(request._id).populate(REQUEST_POPULATE as never);
    res.json({ request: populated });
  } catch (err) { next(err); }
};

// DELETE /imaging/requests/:id  (annulation)

export const cancelRequest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const request = await ImagingRequest.findById(req.params.id);
    if (!request) throw new AppError('Demande introuvable.', 404);
    if (request.status === 'completed') throw new AppError('Impossible d\'annuler une demande terminée.', 400);

    request.status = 'cancelled';
    await request.save();
    res.json({ message: 'Demande annulée.' });
  } catch (err) { next(err); }
};

// GET /imaging/patient/:patientId

export const getPatientHistory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    // Un patient ne consulte que son propre historique
    if (req.user!.role === 'patient') {
      const pat = await Patient.findOne({ user: req.user!.id }).select('_id');
      if (!pat || (pat._id as any).toString() !== req.params.patientId)
        throw new AppError('Accès refusé.', 403);
    }
    const requests = await ImagingRequest.find({ patient: req.params.patientId })
      .populate(REQUEST_POPULATE as never)
      .sort({ createdAt: -1 });
    res.json({ requests });
  } catch (err) { next(err); }
};
