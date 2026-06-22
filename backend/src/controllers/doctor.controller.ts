import { Request, Response, NextFunction } from 'express';
import { Doctor } from '../models/doctor.model';
import { User } from '../models/user.model';
import { Role } from '../models/role.model';
import { AppError } from '../middlewares/error.middleware';
import { sendWelcomeEmail, generateTempPassword } from '../services/email.service';
import { Settings } from '../models/settings.model';

const DAY_MAP: Record<number, string> = { 0: 'sunday', 1: 'monday', 2: 'tuesday', 3: 'wednesday', 4: 'thursday', 5: 'friday', 6: 'saturday' };

const DOCTOR_POPULATE = [
  { path: 'user', select: '-password' },
  { path: 'department', select: 'name code icon' },
];

export const getAllDoctors = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { department, specialty, available, search, page = 1, limit = 50 } = req.query;
    const skip = (Number(page) - 1) * Number(limit);
    const filter: Record<string, unknown> = {};
    if (department) filter.department = department;
    if (specialty)  filter.specialty  = new RegExp(String(specialty), 'i');
    if (available === 'true') filter.isAvailableNow = true;

    let query = Doctor.find(filter);

    if (search) {
      const re    = new RegExp(String(search), 'i');
      const users = await User.find({ role: 'doctor', $or: [{ firstName: re }, { lastName: re }, { email: re }] }).select('_id');
      filter.user = { $in: users.map(u => u._id) };
      query = Doctor.find(filter);
    }

    const [doctors, total] = await Promise.all([
      query.populate(DOCTOR_POPULATE as any).skip(skip).limit(Number(limit)).sort({ createdAt: -1 }),
      Doctor.countDocuments(filter),
    ]);

    res.json({ doctors, total, page: Number(page), totalPages: Math.ceil(total / Number(limit)) });
  } catch (err) { next(err); }
};

export const getMyDoctorProfile = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const doctor = await Doctor.findOne({ user: req.user!.id }).populate(DOCTOR_POPULATE as any);
    if (!doctor) { res.status(404).json({ message: 'Profil médecin introuvable.' }); return; }
    res.json({ doctor });
  } catch (err) { next(err); }
};

export const getDoctorById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const doctor = await Doctor.findById(req.params.id).populate(DOCTOR_POPULATE as any);
    if (!doctor) throw new AppError('Médecin introuvable.', 404);
    res.json({ doctor });
  } catch (err) { next(err); }
};

// ── Admin : créer un médecin ──────────────────────────────────────────────────

export const createDoctor = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const {
      email, firstName, lastName, phone,
      specialty, department, licenseNumber,
      consultationFee, teleconsultationFee,
      experience, bio, availability,
    } = req.body;

    if (!email || !firstName || !lastName || !specialty || !department || !licenseNumber || !consultationFee)
      throw new AppError('Champs obligatoires manquants.', 400);

    if (await User.findOne({ email })) throw new AppError('Cet email est déjà utilisé.', 409);
    if (await Doctor.findOne({ licenseNumber })) throw new AppError('Ce numéro de licence est déjà enregistré.', 409);

    const settings   = await Settings.findOne();
    const clinicName = settings?.structureName ?? 'MediCare 360';

    // Trouver le rôle système "Médecin"
    const doctorRole = await Role.findOne({ code: 'doctor' });

    const tempPassword = generateTempPassword();

    const user = await User.create({
      email, firstName, lastName, phone,
      role: 'doctor',
      password: tempPassword,
      mustChangePassword: true,
      roleRef: doctorRole?._id,
    });

    const defaultAvailability = availability ?? [
      { day: 'monday',    startTime: '08:00', endTime: '17:00', slotDuration: 30, isAvailable: true },
      { day: 'tuesday',   startTime: '08:00', endTime: '17:00', slotDuration: 30, isAvailable: true },
      { day: 'wednesday', startTime: '08:00', endTime: '17:00', slotDuration: 30, isAvailable: true },
      { day: 'thursday',  startTime: '08:00', endTime: '17:00', slotDuration: 30, isAvailable: true },
      { day: 'friday',    startTime: '08:00', endTime: '17:00', slotDuration: 30, isAvailable: true },
      { day: 'saturday',  startTime: '08:00', endTime: '12:00', slotDuration: 30, isAvailable: false },
      { day: 'sunday',    startTime: '08:00', endTime: '12:00', slotDuration: 30, isAvailable: false },
    ];

    const doctor = await Doctor.create({
      user:               user._id,
      department,
      specialty,
      licenseNumber,
      consultationFee,
      teleconsultationFee: teleconsultationFee || undefined,
      experience:          experience          || 0,
      bio:                 bio                 || '',
      availability:        defaultAvailability,
    });

    sendWelcomeEmail({ to: email, firstName, lastName, password: tempPassword, clinicName })
      .catch(err => console.error('Erreur envoi email médecin:', err));

    const populated = await Doctor.findById(doctor._id).populate(DOCTOR_POPULATE as any);
    res.status(201).json({ doctor: populated, tempPassword });
  } catch (err) { next(err); }
};

export const updateDoctor = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const allowed = ['specialty', 'bio', 'experience', 'consultationFee', 'teleconsultationFee', 'availability', 'department', 'isAvailableNow'];
    const doctorUpdate = Object.fromEntries(Object.entries(req.body).filter(([k]) => allowed.includes(k)));

    const userAllowed = ['firstName', 'lastName', 'phone'];
    const userUpdate = Object.fromEntries(Object.entries(req.body).filter(([k]) => userAllowed.includes(k)));

    const doctor = await Doctor.findById(req.params.id);
    if (!doctor) throw new AppError('Médecin introuvable.', 404);

    if (Object.keys(userUpdate).length > 0) {
      await User.findByIdAndUpdate(doctor.user, userUpdate, { runValidators: true });
    }

    const updated = await Doctor.findByIdAndUpdate(req.params.id, doctorUpdate, { new: true, runValidators: true })
      .populate(DOCTOR_POPULATE as any);

    res.json({ doctor: updated });
  } catch (err) { next(err); }
};

// ── Admin : désactiver un médecin ─────────────────────────────────────────────

export const deleteDoctor = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const doctor = await Doctor.findById(req.params.id);
    if (!doctor) throw new AppError('Médecin introuvable.', 404);
    await User.findByIdAndUpdate(doctor.user, { isActive: false });
    res.json({ message: 'Médecin désactivé.' });
  } catch (err) { next(err); }
};

// ── Admin : réactiver un médecin ──────────────────────────────────────────────

export const reactivateDoctor = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const doctor = await Doctor.findById(req.params.id);
    if (!doctor) throw new AppError('Médecin introuvable.', 404);
    await User.findByIdAndUpdate(doctor.user, { isActive: true });
    res.json({ message: 'Médecin réactivé.' });
  } catch (err) { next(err); }
};

// ── Admin : renvoyer l'email de bienvenue ─────────────────────────────────────

export const resendDoctorEmail = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const doctor = await Doctor.findById(req.params.id).populate('user', '-password');
    if (!doctor) throw new AppError('Médecin introuvable.', 404);
    const u = doctor.user as unknown as { email: string; firstName: string; lastName: string };

    const settings    = await Settings.findOne();
    const clinicName  = settings?.structureName ?? 'MediCare 360';
    const tempPassword = generateTempPassword();

    await User.findByIdAndUpdate(doctor.user, { password: tempPassword, mustChangePassword: true });
    await sendWelcomeEmail({ to: u.email, firstName: u.firstName, lastName: u.lastName, password: tempPassword, clinicName });

    res.json({ message: 'Email de bienvenue renvoyé.' });
  } catch (err) { next(err); }
};

// ── Upload photo (médecin connecté) ──────────────────────────────────────────

export const uploadMyDoctorPhoto = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.file) throw new AppError('Aucun fichier reçu.', 400);
    const photoPath = `/uploads/avatars/${req.file.filename}`;
    const doctor = await Doctor.findOneAndUpdate(
      { user: req.user!.id },
      { photo: photoPath },
      { new: true }
    ).populate(DOCTOR_POPULATE as any);
    if (!doctor) throw new AppError('Profil médecin introuvable.', 404);
    res.json({ photo: photoPath, doctor });
  } catch (err) { next(err); }
};

// ── Admin : upload photo pour un médecin ─────────────────────────────────────

export const uploadDoctorPhoto = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.file) throw new AppError('Aucun fichier reçu.', 400);
    const photoPath = `/uploads/avatars/${req.file.filename}`;
    const doctor = await Doctor.findByIdAndUpdate(
      req.params.id,
      { photo: photoPath },
      { new: true }
    ).populate(DOCTOR_POPULATE as any);
    if (!doctor) throw new AppError('Médecin introuvable.', 404);
    res.json({ photo: photoPath, doctor });
  } catch (err) { next(err); }
};

export const getDoctorAvailability = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const doctor = await Doctor.findById(req.params.id);
    if (!doctor) throw new AppError('Médecin introuvable.', 404);
    const d   = req.query.date ? new Date(String(req.query.date)) : new Date();
    const day = DAY_MAP[d.getDay()];
    const slot = doctor.availability.find(a => a.day === day && a.isAvailable) || null;
    res.json({ availability: slot, date: d });
  } catch (err) { next(err); }
};
