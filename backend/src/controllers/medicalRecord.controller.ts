import { Request, Response, NextFunction } from 'express';
import { MedicalRecord } from '../models/medical-record.model';
import { Patient } from '../models/patient.model';
import { Doctor } from '../models/doctor.model';
import { AppError } from '../middlewares/error.middleware';

const RECORD_POPULATE = [
  { path: 'doctor',  populate: { path: 'user', select: 'firstName lastName' } },
  { path: 'patient', populate: { path: 'user', select: 'firstName lastName' } },
];

// ── Liste des consultations d'un patient ─────────────────────────────────────

export const getPatientRecords = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { patientId } = req.params;
    const { page = 1, limit = 20, type } = req.query;
    const skip   = (Number(page) - 1) * Number(limit);
    const filter: Record<string, unknown> = { patient: patientId };

    // Un patient ne peut voir que ses propres dossiers
    if (req.user!.role === 'patient') {
      const myPatient = await Patient.findOne({ user: req.user!.id });
      if (!myPatient || String(myPatient._id) !== String(patientId))
        throw new AppError('Accès non autorisé.', 403);
    }

    if (type) filter.type = type;

    const [records, total] = await Promise.all([
      MedicalRecord.find(filter)
        .populate(RECORD_POPULATE as any)
        .skip(skip).limit(Number(limit)).sort({ date: -1 }),
      MedicalRecord.countDocuments(filter),
    ]);

    res.json({ records, total, page: Number(page), totalPages: Math.ceil(total / Number(limit)) });
  } catch (err) { next(err); }
};

// ── Détail d'une consultation ─────────────────────────────────────────────────

export const getRecord = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const record = await MedicalRecord.findById(req.params.recordId)
      .populate(RECORD_POPULATE as any);
    if (!record) throw new AppError('Consultation introuvable.', 404);
    res.json({ record });
  } catch (err) { next(err); }
};

// ── Créer une consultation (médecin / admin) ──────────────────────────────────

export const createRecord = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { patientId } = req.params;

    // Résoudre le docteur connecté si role=doctor
    let doctorId = req.body.doctor;
    if (!doctorId && req.user!.role === 'doctor') {
      const doc = await Doctor.findOne({ user: req.user!.id });
      if (!doc) throw new AppError('Profil médecin introuvable.', 404);
      doctorId = doc._id;
    }
    if (!doctorId) throw new AppError('Le médecin est requis.', 400);

    const patient = await Patient.findById(patientId);
    if (!patient) throw new AppError('Patient introuvable.', 404);

    const record = await MedicalRecord.create({
      patient:       patientId,
      doctor:        doctorId,
      appointment:   req.body.appointment,
      date:          req.body.date || new Date(),
      type:          req.body.type || 'consultation',
      vitals:        req.body.vitals,
      chiefComplaint: req.body.chiefComplaint,
      diagnosis:     req.body.diagnosis,
      treatment:     req.body.treatment,
      notes:         req.body.notes,
      prescriptions: req.body.prescriptions || [],
      documents:     req.body.documents     || [],
      followUpDate:  req.body.followUpDate,
      isConfidential: req.body.isConfidential || false,
    });

    const populated = await MedicalRecord.findById(record._id)
      .populate(RECORD_POPULATE as any);

    res.status(201).json({ record: populated });
  } catch (err) { next(err); }
};

// ── Mettre à jour une consultation ────────────────────────────────────────────

export const updateRecord = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const allowed = [
      'date', 'type', 'vitals', 'chiefComplaint', 'diagnosis',
      'treatment', 'notes', 'prescriptions', 'documents',
      'followUpDate', 'isConfidential',
    ];
    const update = Object.fromEntries(
      Object.entries(req.body).filter(([k]) => allowed.includes(k))
    );
    const record = await MedicalRecord.findByIdAndUpdate(
      req.params.recordId, update, { new: true, runValidators: true }
    ).populate(RECORD_POPULATE as any);

    if (!record) throw new AppError('Consultation introuvable.', 404);
    res.json({ record });
  } catch (err) { next(err); }
};

// ── Supprimer une consultation ────────────────────────────────────────────────

export const deleteRecord = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const record = await MedicalRecord.findByIdAndDelete(req.params.recordId);
    if (!record) throw new AppError('Consultation introuvable.', 404);
    res.json({ message: 'Consultation supprimée.' });
  } catch (err) { next(err); }
};
