import fs from 'fs';
import path from 'path';
import { Request, Response, NextFunction } from 'express';
import { MedicalRecord } from '../models/medical-record.model';
import { Appointment } from '../models/appointment.model';
import { Patient } from '../models/patient.model';
import { Doctor } from '../models/doctor.model';
import { PatientDocument } from '../models/patient-document.model';
import { Settings } from '../models/settings.model';
import { AppError } from '../middlewares/error.middleware';
import { DoctorRating } from '../models/doctor-rating.model';
import { DOC_DIR } from '../middlewares/upload.middleware';
import { generateConsultationPdf, generateOrdonnancePdf } from '../services/pdf.service';

interface PrescriptionInput {
  medication:    string;
  dosage:        string;
  frequency:     string;
  duration:      string;
  instructions?: string;
  /** Référence au catalogue Pharmacie, si la ligne en vient */
  drug?:         string;
  /** Quantité à délivrer */
  quantity?:     number;
}

const RECORD_POPULATE = [
  { path: 'doctor',      select: 'consultationFee specialty user', populate: { path: 'user', select: 'firstName lastName' } },
  { path: 'patient',     populate: { path: 'user', select: 'firstName lastName' } },
  { path: 'appointment', select:   'date startTime endTime motif type status' },
];

// ── Créer une consultation depuis l'agenda ────────────────────────────────────
// POST /consultations
// Body: appointmentId, vitals?, symptoms?, chiefComplaint?, examination?,
//       diagnosis?, treatment?, prescriptions[], notes?, followUpDate?, type?

export const createConsultation = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const {
      appointmentId, vitals, symptoms, chiefComplaint, examination,
      diagnosis, treatment, notes, followUpDate, type = 'consultation',
    } = req.body;

    // Nettoyer : ne garder que les prescriptions avec les champs obligatoires remplis.
    // `drug` relie la ligne au catalogue (délivrance possible en Pharmacie) ;
    // sans lui, la prescription reste du texte libre.
    const prescriptions: PrescriptionInput[] =
      ((req.body.prescriptions ?? []) as any[])
        .filter(p => p.medication?.trim() && p.dosage?.trim() && p.duration?.trim())
        .map(p => ({
          medication:   p.medication.trim(),
          dosage:       p.dosage.trim(),
          frequency:    p.frequency?.trim() || '',
          duration:     p.duration.trim(),
          instructions: p.instructions?.trim() || undefined,
          drug:         p.drug || undefined,
          quantity:     p.quantity != null && Number(p.quantity) > 0 ? Number(p.quantity) : undefined,
        }));

    if (!appointmentId) throw new AppError('L\'identifiant du rendez-vous est requis.', 400);

    // Résoudre le médecin connecté
    let doctorDoc: InstanceType<typeof Doctor> | null = null;
    if (req.user!.role === 'doctor') {
      doctorDoc = await Doctor.findOne({ user: req.user!.id }).populate('user', 'firstName lastName');
      if (!doctorDoc) throw new AppError('Profil médecin introuvable.', 403);
    }

    // Charger le rendez-vous
    const appointment = await Appointment.findById(appointmentId)
      .populate({ path: 'patient', populate: { path: 'user', select: 'firstName lastName' } })
      .populate({ path: 'doctor',  populate: { path: 'user', select: 'firstName lastName' } });
    if (!appointment) throw new AppError('Rendez-vous introuvable.', 404);

    // Vérification propriété si médecin
    if (doctorDoc) {
      const apptDoctorId = (appointment.doctor as any)._id?.toString() ?? appointment.doctor.toString();
      if (apptDoctorId !== (doctorDoc._id as any).toString())
        throw new AppError('Vous ne pouvez ouvrir que vos propres consultations.', 403);
    }

    const doctorId = doctorDoc
      ? (doctorDoc._id as any).toString()
      : (appointment.doctor as any)._id?.toString() ?? appointment.doctor.toString();

    const patientDoc = appointment.patient as any;
    const patientId  = patientDoc._id?.toString() ?? appointment.patient.toString();

    // Vérifier qu'une consultation n'existe pas déjà pour ce RDV
    const existing = await MedicalRecord.findOne({ appointment: appointmentId });
    if (existing) throw new AppError('Une consultation existe déjà pour ce rendez-vous.', 409);

    // Créer l'entrée MedicalRecord
    const record = await MedicalRecord.create({
      patient:       patientId,
      doctor:        doctorId,
      appointment:   appointmentId,
      date:          appointment.date,
      type,
      vitals:        vitals || undefined,
      chiefComplaint: chiefComplaint || undefined,
      treatment:     `${symptoms ? `Symptômes : ${symptoms}\n` : ''}${examination ? `Examen : ${examination}\n` : ''}${treatment || ''}`.trim() || undefined,
      diagnosis:     diagnosis || undefined,
      notes:         notes || undefined,
      prescriptions: prescriptions.map(p => ({
        medication:   p.medication,
        dosage:       p.dosage,
        frequency:    p.frequency,
        duration:     p.duration,
        instructions: p.instructions,
        drug:         p.drug,
        quantity:     p.quantity,
      })),
      followUpDate: followUpDate ? new Date(followUpDate) : undefined,
    });

    // Passer le RDV à 'completed'
    await Appointment.findByIdAndUpdate(appointmentId, { status: 'completed' });

    // Clinique + infos PDF
    const [settings, patientFull, docFull] = await Promise.all([
      Settings.findOne(),
      Patient.findById(patientId).populate('user', 'firstName lastName'),
      doctorDoc
        ? Doctor.findById(doctorId).populate('user', 'firstName lastName')
        : Doctor.findById(doctorId).populate('user', 'firstName lastName'),
    ]);

    const clinicInfo = {
      name:               settings?.structureName       ?? 'MediCare 360',
      structureType:      settings?.structureType,
      registrationNumber: settings?.registrationNumber,
      slogan:             settings?.slogan,
      address: [settings?.address?.street, settings?.address?.city, settings?.address?.country].filter(Boolean).join(', '),
      phones:  settings?.phones ?? [],
      email:   settings?.email  ?? '',
      logo:    settings?.logo,
    };

    const docUser = (docFull?.user as any);
    const doctorInfo = {
      firstName:     docUser?.firstName  ?? '',
      lastName:      docUser?.lastName   ?? '',
      specialty:     (docFull as any)?.specialty     ?? '',
      licenseNumber: (docFull as any)?.licenseNumber ?? '',
    };

    const patUser = (patientFull?.user as any);
    const patientInfo = {
      firstName:   patUser?.firstName ?? '',
      lastName:    patUser?.lastName  ?? '',
      patientId:   patientFull?.patientId ?? '',
      dateOfBirth: patientFull?.dateOfBirth ? new Date(patientFull.dateOfBirth) : undefined,
      gender:      patientFull?.gender,
    };

    const generatedDocs: InstanceType<typeof PatientDocument>[] = [];
    const saveDoc = async (buffer: Buffer, docType: string, title: string) => {
      const uid      = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const filename = `gen-${uid}.pdf`;
      fs.writeFileSync(path.join(DOC_DIR, filename), buffer);
      const doc = await PatientDocument.create({
        patient:       patientId,
        uploadedBy:    req.user!.id,
        doctor:        doctorId,
        type:          docType,
        title,
        filename,
        originalName:  `${title.replace(/\s+/g, '_')}.pdf`,
        mimeType:      'application/pdf',
        size:          buffer.length,
        isGenerated:   true,
        consultationId: record._id,
      });
      const populated = await PatientDocument.findById(doc._id)
        .populate('uploadedBy', 'firstName lastName role');
      if (populated) generatedDocs.push(populated);
    };

    // Compte-rendu PDF
    const crBuffer = await generateConsultationPdf({
      clinic:        clinicInfo,
      doctor:        doctorInfo,
      patient:       patientInfo,
      date:          appointment.date,
      type,
      vitals:        vitals,
      chiefComplaint,
      symptoms,
      examination,
      diagnosis,
      treatment,
      prescriptions: prescriptions.map((p: { medication: string; dosage: string; frequency: string; duration: string; instructions?: string }) => ({
        medication:    p.medication,
        dosage:        p.dosage,
        frequency:     p.frequency,
        duration:      p.duration,
        instructions:  p.instructions,
      })),
      notes,
      followUpDate: followUpDate ? new Date(followUpDate) : undefined,
    });
    const patName = `${patientInfo.firstName} ${patientInfo.lastName}`.trim();
    const dateStr = appointment.date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
    await saveDoc(crBuffer, 'compte-rendu', `Compte-rendu consultation — ${patName} — ${dateStr}`);

    // Ordonnance séparée si prescriptions présentes
    if (prescriptions.length > 0) {
      const rxBuffer = await generateOrdonnancePdf({
        clinic:   clinicInfo,
        doctor:   doctorInfo,
        patient:  patientInfo,
        date:     appointment.date,
        medications: prescriptions.map((p: { medication: string; dosage: string; duration: string; instructions?: string }) => ({
          name:         p.medication,
          dosage:       p.dosage,
          duration:     p.duration,
          instructions: p.instructions ?? '',
        })),
        notes,
      });
      await saveDoc(rxBuffer, 'ordonnance', `Ordonnance — ${patName} — ${dateStr}`);
    }

    const populated = await MedicalRecord.findById(record._id).populate(RECORD_POPULATE as any);
    res.status(201).json({ consultation: populated, documents: generatedDocs });
  } catch (err) { next(err); }
};

// ── Récupérer la consultation d'un rendez-vous ────────────────────────────────
// GET /consultations?appointment=:id

export const getConsultationByAppointment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { appointment } = req.query;
    if (!appointment) throw new AppError('L\'identifiant du rendez-vous est requis.', 400);

    const record = await MedicalRecord.findOne({ appointment }).populate(RECORD_POPULATE as any);
    if (!record) { res.json({ consultation: null }); return; }

    res.json({ consultation: record });
  } catch (err) { next(err); }
};

// ── Liste paginée des consultations (module admin) ────────────────────────────
// GET /consultations/list?doctor=&patient=&type=&dateFrom=&dateTo=&myConsultations=&page=&limit=

const LIST_POPULATE = [
  { path: 'doctor',  populate: { path: 'user', select: 'firstName lastName' } },
  {
    path: 'patient',
    select: 'user patientId dateOfBirth gender bloodGroup allergies',
    populate: { path: 'user', select: 'firstName lastName email' },
  },
  { path: 'appointment', select: 'date startTime endTime motif type status' },
];

export const getConsultations = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { doctor, patient, type, dateFrom, dateTo, page = 1, limit = 20 } = req.query;
    const role = req.user!.role;

    const filter: Record<string, unknown> = {};

    if (role === 'doctor') {
      // Médecin : uniquement ses consultations
      const doc = await Doctor.findOne({ user: req.user!.id });
      if (doc) filter.doctor = doc._id;
    } else if (role === 'patient') {
      // Patient : uniquement ses propres consultations
      const pat = await Patient.findOne({ user: req.user!.id });
      if (!pat) { res.json({ consultations: [], total: 0, page: 1, totalPages: 0 }); return; }
      filter.patient = pat._id;
    } else {
      // Admin / Staff : filtres libres
      if (doctor)  filter.doctor  = doctor;
      if (patient) filter.patient = patient;
    }

    if (type) filter.type = type;

    if (dateFrom || dateTo) {
      const range: Record<string, Date> = {};
      if (dateFrom) range.$gte = new Date(String(dateFrom));
      if (dateTo)   { const d = new Date(String(dateTo)); d.setHours(23, 59, 59, 999); range.$lte = d; }
      filter.date = range;
    }

    const skip = (Number(page) - 1) * Number(limit);
    const [consultations, total] = await Promise.all([
      MedicalRecord.find(filter)
        .populate(LIST_POPULATE as any)
        .sort({ date: -1, createdAt: -1 })
        .skip(skip)
        .limit(Number(limit)),
      MedicalRecord.countDocuments(filter),
    ]);

    res.json({ consultations, total, page: Number(page), totalPages: Math.ceil(total / Number(limit)) });
  } catch (err) { next(err); }
};

// ── Noter une consultation (patient uniquement) ───────────────────────────────
// POST /consultations/:id/rate   { score: 1-5, comment? }

export const rateConsultation = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (req.user!.role !== 'patient') throw new AppError('Seul un patient peut noter une consultation.', 403);

    const { score, comment } = req.body;
    if (!score || score < 1 || score > 5) throw new AppError('La note doit être entre 1 et 5.', 400);

    const record = await MedicalRecord.findById(req.params.id).populate('doctor patient');
    if (!record) throw new AppError('Consultation introuvable.', 404);

    // Vérifier que c'est bien le patient de cette consultation
    const pat = await Patient.findOne({ user: req.user!.id });
    if (!pat || (record.patient as any)._id?.toString() !== (pat._id as any).toString()) {
      throw new AppError('Accès refusé.', 403);
    }

    const existing = await DoctorRating.findOne({ consultation: req.params.id });
    if (existing) throw new AppError('Vous avez déjà noté cette consultation.', 409);

    const rating = await DoctorRating.create({
      doctor:       record.doctor,
      patient:      pat._id,
      consultation: record._id,
      score:        Number(score),
      comment:      comment?.trim() || undefined,
    });

    res.status(201).json({ rating });
  } catch (err) { next(err); }
};

// ── Notes d'un médecin ────────────────────────────────────────────────────────
// GET /consultations/doctor/:doctorId/ratings

export const getDoctorRatings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { doctorId } = req.params;

    const [ratings, stats] = await Promise.all([
      DoctorRating.find({ doctor: doctorId })
        .populate({ path: 'patient', populate: { path: 'user', select: 'firstName lastName' } })
        .sort({ createdAt: -1 })
        .limit(20)
        .lean(),
      DoctorRating.aggregate([
        { $match: { doctor: new (require('mongoose').Types.ObjectId)(doctorId) } },
        { $group: {
          _id:   null,
          avg:   { $avg: '$score' },
          count: { $sum: 1 },
          dist:  { $push: '$score' },
        }},
      ]),
    ]);

    const agg    = stats[0];
    const avgScore = agg ? Math.round(agg.avg * 10) / 10 : null;
    const dist: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    if (agg?.dist) { for (const s of agg.dist) dist[s] = (dist[s] ?? 0) + 1; }

    res.json({ ratings, avgScore, count: agg?.count ?? 0, distribution: dist });
  } catch (err) { next(err); }
};
