import fs from 'fs';
import path from 'path';
import { Request, Response, NextFunction } from 'express';
import { PatientDocument } from '../models/patient-document.model';
import { Patient } from '../models/patient.model';
import { Doctor } from '../models/doctor.model';
import { Settings } from '../models/settings.model';
import { AppError } from '../middlewares/error.middleware';
import { DOC_DIR } from '../middlewares/upload.middleware';
import { generateOrdonnancePdf, generateAnalysesPdf } from '../services/pdf.service';

// ── Helpers accès ─────────────────────────────────────────────────────────────

async function assertDocAccess(
  patientId: string,
  userId: string,
  role: string,
  requireDoctor = false,
): Promise<{ patient: InstanceType<typeof Patient>; doctorId?: string }> {
  const patient = await Patient.findById(patientId);
  if (!patient) throw new AppError('Patient introuvable.', 404);

  if (role === 'admin') return { patient };

  if (role === 'doctor') {
    const doctor = await Doctor.findOne({ user: userId });
    if (!doctor) throw new AppError('Profil medecin introuvable.', 403);

    const isTreating = patient.doctors.some(d => d.toString() === (doctor._id as any).toString());
    if (!isTreating && requireDoctor) throw new AppError('Vous ne suivez pas ce patient.', 403);
    if (!isTreating) {
      // Pour la lecture, on autorise le médecin traitant uniquement
      throw new AppError('Vous ne suivez pas ce patient.', 403);
    }
    return { patient, doctorId: (doctor._id as any).toString() };
  }

  if (role === 'patient') {
    if (patient.user.toString() !== userId)
      throw new AppError('Acces refuse.', 403);
    return { patient };
  }

  throw new AppError('Acces refuse.', 403);
}

// ── Lister les documents d'un patient ────────────────────────────────────────

export const listDocuments = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { patientId } = req.params;
    await assertDocAccess(patientId, req.user!.id, req.user!.role);

    const docs = await PatientDocument.find({ patient: patientId })
      .populate('uploadedBy', 'firstName lastName role')
      .sort({ createdAt: -1 });

    res.json({ documents: docs });
  } catch (err) { next(err); }
};

// ── Uploader un document ──────────────────────────────────────────────────────

export const uploadPatientDocument = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.file) throw new AppError('Aucun fichier recu.', 400);

    const { patientId } = req.params;
    const { type = 'autre', title, description } = req.body;

    if (!title) throw new AppError('Le titre est requis.', 400);

    const { doctorId } = await assertDocAccess(patientId, req.user!.id, req.user!.role, true);

    const doc = await PatientDocument.create({
      patient:      patientId,
      uploadedBy:   req.user!.id,
      doctor:       doctorId,
      type,
      title,
      description:  description || undefined,
      filename:     req.file.filename,
      originalName: req.file.originalname,
      mimeType:     req.file.mimetype,
      size:         req.file.size,
      isGenerated:  false,
    });

    const populated = await PatientDocument.findById(doc._id)
      .populate('uploadedBy', 'firstName lastName role');

    res.status(201).json({ document: populated });
  } catch (err) { next(err); }
};

// ── Télécharger un document ───────────────────────────────────────────────────

export const downloadDocument = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const doc = await PatientDocument.findById(req.params.docId);
    if (!doc) throw new AppError('Document introuvable.', 404);

    await assertDocAccess(doc.patient.toString(), req.user!.id, req.user!.role);

    const filePath = path.join(DOC_DIR, doc.filename);
    if (!fs.existsSync(filePath)) throw new AppError('Fichier introuvable sur le serveur.', 404);

    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(doc.originalName)}"`);
    res.setHeader('Content-Type', doc.mimeType);
    fs.createReadStream(filePath).pipe(res);
  } catch (err) { next(err); }
};

// ── Supprimer un document ─────────────────────────────────────────────────────

export const deleteDocument = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const doc = await PatientDocument.findById(req.params.docId);
    if (!doc) throw new AppError('Document introuvable.', 404);

    if (req.user!.role !== 'admin') {
      if (doc.uploadedBy.toString() !== req.user!.id)
        throw new AppError('Vous ne pouvez supprimer que vos propres documents.', 403);
    }

    // Supprimer le fichier physique
    const filePath = path.join(DOC_DIR, doc.filename);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

    await doc.deleteOne();
    res.json({ message: 'Document supprime.' });
  } catch (err) { next(err); }
};

// ── Générer un PDF (ordonnance ou analyses) ───────────────────────────────────

export const generatePdf = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (req.user!.role !== 'doctor')
      throw new AppError('Seuls les medecins peuvent generer des ordonnances.', 403);

    const { patientId, type, title, data } = req.body;
    if (!patientId || !type || !title || !data)
      throw new AppError('Donnees manquantes.', 400);

    // Profil médecin connecté
    const doctor = await Doctor.findOne({ user: req.user!.id }).populate('user', 'firstName lastName');
    if (!doctor) throw new AppError('Profil medecin introuvable.', 403);

    // Patient + clinique en parallèle
    const [patient, settings] = await Promise.all([
      Patient.findById(patientId).populate('user', 'firstName lastName'),
      Settings.findOne(),
    ]);
    if (!patient) throw new AppError('Patient introuvable.', 404);

    // Vérifier que ce médecin suit ce patient
    const doctorId = (doctor._id as any).toString();
    const treats = patient.doctors.some(d => d.toString() === doctorId);
    if (!treats) throw new AppError('Vous ne suivez pas ce patient.', 403);

    const docUser = doctor.user as any;
    const patUser = patient.user as any;

    const clinicInfo = {
      name:               settings?.structureName       ?? 'MediCare 360',
      structureType:      settings?.structureType,
      registrationNumber: settings?.registrationNumber,
      slogan:             settings?.slogan,
      address: [settings?.address?.street, settings?.address?.city, settings?.address?.country].filter(Boolean).join(', '),
      phones:  settings?.phones ?? [],
      email:   settings?.email ?? '',
      logo:    settings?.logo,
    };

    const doctorInfo = {
      firstName:     docUser?.firstName ?? 'Medecin',
      lastName:      docUser?.lastName  ?? '',
      specialty:     (doctor as any)?.specialty ?? '',
      licenseNumber: (doctor as any)?.licenseNumber ?? '',
    };

    const patientInfo = {
      firstName:   patUser?.firstName ?? '',
      lastName:    patUser?.lastName  ?? '',
      patientId:   patient.patientId,
      dateOfBirth: patient.dateOfBirth,
      gender:      patient.gender,
    };

    let pdfBuffer: Buffer;
    if (type === 'ordonnance') {
      pdfBuffer = await generateOrdonnancePdf({
        clinic:      clinicInfo,
        doctor:      doctorInfo,
        patient:     patientInfo,
        date:        new Date(),
        medications: data.medications ?? [],
        notes:       data.notes,
      });
    } else if (type === 'analyse') {
      pdfBuffer = await generateAnalysesPdf({
        clinic:         clinicInfo,
        doctor:         doctorInfo,
        patient:        patientInfo,
        date:           new Date(),
        tests:          data.tests ?? [],
        clinicalReason: data.clinicalReason,
        urgency:        data.urgency ?? 'normal',
        notes:          data.notes,
      });
    } else {
      throw new AppError('Type de document non supporte.', 400);
    }

    // Sauvegarder le PDF
    const uid      = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const filename = `gen-${uid}.pdf`;
    const filePath = path.join(DOC_DIR, filename);
    fs.writeFileSync(filePath, pdfBuffer);

    const doc = await PatientDocument.create({
      patient:      patientId,
      uploadedBy:   req.user!.id,
      doctor:       doctorId,
      type,
      title,
      description:  data.notes,
      filename,
      originalName: `${title.replace(/\s+/g, '_')}.pdf`,
      mimeType:     'application/pdf',
      size:         pdfBuffer.length,
      isGenerated:  true,
      consultationId: data.consultationId,
    });

    const populated = await PatientDocument.findById(doc._id)
      .populate('uploadedBy', 'firstName lastName role');

    res.status(201).json({ document: populated });
  } catch (err) { next(err); }
};
