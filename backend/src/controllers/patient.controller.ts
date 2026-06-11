import path from 'path';
import { Request, Response, NextFunction } from 'express';
import { Patient } from '../models/patient.model';
import { User } from '../models/user.model';
import { AppError } from '../middlewares/error.middleware';
import { sendWelcomeEmail, generateTempPassword } from '../services/email.service';
import { Settings } from '../models/settings.model';
import { Emergency } from '../models/emergency.model';

// ── Helpers ───────────────────────────────────────────────────────────────────

const PATIENT_POPULATE = [
  { path: 'user', select: '-password' },
  { path: 'doctors', populate: { path: 'user', select: 'firstName lastName' } },
];

// ── Profil du patient connecté ────────────────────────────────────────────────

export const getMyProfile = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const patient = await Patient.findOne({ user: req.user!.id })
      .populate(PATIENT_POPULATE as any);
    if (!patient) throw new AppError('Profil patient introuvable.', 404);
    res.json({ patient });
  } catch (err) { next(err); }
};

// ── Mise à jour infos personnelles (patient uniquement) ───────────────────────

export const updateMyPersonalInfo = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { firstName, lastName, phone, address, emergencyContact } = req.body;

    // Mise à jour user (données identité)
    const userUpdate: Record<string, unknown> = {};
    if (firstName) userUpdate.firstName = firstName;
    if (lastName)  userUpdate.lastName  = lastName;
    if (phone !== undefined) userUpdate.phone = phone;

    if (Object.keys(userUpdate).length > 0) {
      await User.findByIdAndUpdate(req.user!.id, userUpdate, { runValidators: true });
    }

    // Mise à jour patient (coordonnées uniquement — PAS les infos médicales)
    const patientUpdate: Record<string, unknown> = {};
    if (address)         patientUpdate.address         = address;
    if (emergencyContact) patientUpdate.emergencyContact = emergencyContact;

    const patient = await Patient.findOneAndUpdate(
      { user: req.user!.id },
      patientUpdate,
      { new: true, runValidators: true }
    ).populate(PATIENT_POPULATE as any);

    if (!patient) throw new AppError('Profil patient introuvable.', 404);
    res.json({ patient });
  } catch (err) { next(err); }
};

// ── Upload avatar (patient connecté) ─────────────────────────────────────────

export const uploadMyAvatar = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.file) throw new AppError('Aucun fichier reçu.', 400);
    const avatarPath = `/uploads/avatars/${req.file.filename}`;
    await User.findByIdAndUpdate(req.user!.id, { avatar: avatarPath });
    res.json({ avatar: avatarPath });
  } catch (err) { next(err); }
};

// ── Admin : upload avatar pour un patient ────────────────────────────────────

export const uploadPatientAvatar = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.file) throw new AppError('Aucun fichier reçu.', 400);
    const patient = await Patient.findById(req.params.id);
    if (!patient) throw new AppError('Patient introuvable.', 404);
    const avatarPath = `/uploads/avatars/${req.file.filename}`;
    await User.findByIdAndUpdate(patient.user, { avatar: avatarPath });
    res.json({ avatar: avatarPath });
  } catch (err) { next(err); }
};

// ── Admin/Médecin : liste des patients ───────────────────────────────────────

export const getAllPatients = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { page = 1, limit = 20, search, gender, bloodGroup, isVip, myPatients } = req.query;
    const skip   = (Number(page) - 1) * Number(limit);
    const filter: Record<string, unknown> = {};

    if (search) {
      const re    = new RegExp(String(search), 'i');
      const users = await User.find({ role: 'patient', $or: [{ firstName: re }, { lastName: re }, { email: re }] }).select('_id');
      filter.user = { $in: users.map(u => u._id) };
    }
    if (gender)    filter.gender    = gender;
    if (bloodGroup) filter.bloodGroup = bloodGroup;
    if (isVip === 'true')  filter.isVip = true;
    if (isVip === 'false') filter.isVip = false;

    // Filtre "mes patients" pour les médecins
    if (myPatients === 'true' && req.user!.role === 'doctor') {
      const { Doctor } = await import('../models/doctor.model');
      const doctor = await Doctor.findOne({ user: req.user!.id });
      if (doctor) filter.doctors = (doctor._id as any);
    }

    const [patients, total] = await Promise.all([
      Patient.find(filter)
        .populate(PATIENT_POPULATE as any)
        .skip(skip).limit(Number(limit)).sort({ createdAt: -1 }),
      Patient.countDocuments(filter),
    ]);
    res.json({ patients, total, page: Number(page), totalPages: Math.ceil(total / Number(limit)) });
  } catch (err) { next(err); }
};

// ── Admin : détail d'un patient ───────────────────────────────────────────────

export const getPatientById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const patient = await Patient.findById(req.params.id)
      .populate(PATIENT_POPULATE as any);
    if (!patient) throw new AppError('Patient introuvable.', 404);
    res.json({ patient });
  } catch (err) { next(err); }
};

// ── Admin : créer un patient ──────────────────────────────────────────────────

export const createPatient = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const {
      email, firstName, lastName, phone,
      dateOfBirth, gender, bloodGroup,
      allergies, chronicConditions, doctors, notes,
      insurance, address, emergencyContact, isVip,
    } = req.body;

    if (await User.findOne({ email })) throw new AppError('Cet email est déjà utilisé.', 409);

    // Récupérer le nom de la clinique pour l'email
    const settings   = await Settings.findOne();
    const clinicName = settings?.structureName ?? 'MediCare 360';

    // Génération du mot de passe temporaire
    const tempPassword = generateTempPassword();

    // Création du compte utilisateur
    const user = await User.create({
      email, firstName, lastName, phone,
      role: 'patient',
      password: tempPassword,
      mustChangePassword: true,
    });

    // Création du dossier patient
    const patient = await Patient.create({
      user:             user._id,
      dateOfBirth,
      gender,
      bloodGroup:       bloodGroup       || undefined,
      allergies:        allergies        || [],
      chronicConditions: chronicConditions || [],
      doctors:          doctors          || [],
      notes:            notes            || '',
      insurance:        insurance        || {},
      address:          address          || {},
      emergencyContact: emergencyContact || {},
      isVip:            !!isVip,
    });

    // Envoi de l'email de bienvenue (non bloquant)
    sendWelcomeEmail({ to: email, firstName, lastName, password: tempPassword, clinicName })
      .catch(err => console.error('Erreur envoi email:', err));

    const populated = await Patient.findById(patient._id)
      .populate(PATIENT_POPULATE as any);

    res.status(201).json({ patient: populated, tempPassword });
  } catch (err) { next(err); }
};

// ── Admin : mise à jour complète (médical inclus) ─────────────────────────────

export const updatePatient = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const {
      firstName, lastName, phone,
      bloodGroup, allergies, chronicConditions, doctors, notes,
      insurance, address, emergencyContact, isVip,
    } = req.body;

    const patient = await Patient.findById(req.params.id);
    if (!patient) throw new AppError('Patient introuvable.', 404);

    const isDoctor = req.user!.role === 'doctor';

    if (isDoctor) {
      // Médecin : champs médicaux uniquement (pas d'identité, assurance, contact)
      const patientUpdate: Record<string, unknown> = {};
      if (bloodGroup        !== undefined) patientUpdate.bloodGroup        = bloodGroup;
      if (allergies         !== undefined) patientUpdate.allergies         = allergies;
      if (chronicConditions !== undefined) patientUpdate.chronicConditions = chronicConditions;
      if (notes             !== undefined) patientUpdate.notes             = notes;

      const updated = await Patient.findByIdAndUpdate(req.params.id, patientUpdate, { new: true, runValidators: true })
        .populate(PATIENT_POPULATE as any);
      res.json({ patient: updated });
      return;
    }

    // Admin / Staff : mise à jour complète
    const userUpdate: Record<string, unknown> = {};
    if (firstName !== undefined) userUpdate.firstName = firstName;
    if (lastName  !== undefined) userUpdate.lastName  = lastName;
    if (phone     !== undefined) userUpdate.phone     = phone;
    if (Object.keys(userUpdate).length > 0) {
      await User.findByIdAndUpdate(patient.user, userUpdate, { runValidators: true });
    }

    const patientUpdate: Record<string, unknown> = {};
    if (bloodGroup         !== undefined) patientUpdate.bloodGroup         = bloodGroup;
    if (allergies          !== undefined) patientUpdate.allergies          = allergies;
    if (chronicConditions  !== undefined) patientUpdate.chronicConditions  = chronicConditions;
    if (doctors            !== undefined) patientUpdate.doctors            = doctors;
    if (notes              !== undefined) patientUpdate.notes              = notes;
    if (insurance          !== undefined) patientUpdate.insurance          = insurance;
    if (address            !== undefined) patientUpdate.address            = address;
    if (emergencyContact   !== undefined) patientUpdate.emergencyContact   = emergencyContact;
    if (isVip              !== undefined) patientUpdate.isVip              = isVip;

    const updated = await Patient.findByIdAndUpdate(req.params.id, patientUpdate, { new: true, runValidators: true })
      .populate(PATIENT_POPULATE as any);

    res.json({ patient: updated });
  } catch (err) { next(err); }
};

// ── Admin : désactiver (soft delete) ─────────────────────────────────────────

export const deletePatient = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const patient = await Patient.findById(req.params.id);
    if (!patient) throw new AppError('Patient introuvable.', 404);
    await User.findByIdAndUpdate(patient.user, { isActive: false });
    res.json({ message: 'Patient désactivé.' });
  } catch (err) { next(err); }
};

// ── Admin : réactiver un patient ──────────────────────────────────────────────

export const reactivatePatient = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const patient = await Patient.findById(req.params.id);
    if (!patient) throw new AppError('Patient introuvable.', 404);
    await User.findByIdAndUpdate(patient.user, { isActive: true });
    res.json({ message: 'Patient réactivé.' });
  } catch (err) { next(err); }
};

// ── Admin : renvoyer l'email de bienvenue ─────────────────────────────────────

export const resendWelcomeEmail = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const patient = await Patient.findById(req.params.id).populate('user', '-password');
    if (!patient) throw new AppError('Patient introuvable.', 404);
    const user = patient.user as unknown as { email: string; firstName: string; lastName: string; mustChangePassword?: boolean };

    const settings   = await Settings.findOne();
    const clinicName = settings?.structureName ?? 'MediCare 360';
    const tempPassword = generateTempPassword();

    // Reset du mot de passe
    await User.findByIdAndUpdate(patient.user, {
      password: tempPassword,
      mustChangePassword: true,
    });

    await sendWelcomeEmail({
      to: user.email, firstName: user.firstName,
      lastName: user.lastName, password: tempPassword, clinicName,
    });

    res.json({ message: 'Email de bienvenue renvoyé.' });
  } catch (err) { next(err); }
};

// ── Historique d'urgences d'un patient ────────────────────────────────────────

export const getPatientEmergencies = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const emergencies = await Emergency.find({ linkedPatient: req.params.id })
      .populate([
        { path: 'assignedDoctor', populate: { path: 'user', select: 'firstName lastName' } },
        { path: 'department',            select: 'name code icon' },
        { path: 'departmentDestination', select: 'name code icon' },
        { path: 'createdBy',             select: 'firstName lastName role' },
      ])
      .sort({ arrivalTime: -1 });
    res.json({ emergencies });
  } catch (err) { next(err); }
};
