import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { User } from '../models/user.model';
import { Patient } from '../models/patient.model';
import { AppError } from '../middlewares/error.middleware';
import { sendPasswordChangedEmail } from '../services/email.service';
import { Settings } from '../models/settings.model';

const signToken = (id: string, role: string) =>
  jwt.sign({ id, role }, process.env.JWT_SECRET!, {
    expiresIn: (process.env.JWT_EXPIRES_IN || '7d') as string,
  } as jwt.SignOptions);

export const register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { email, password, firstName, lastName, phone, role = 'patient', dateOfBirth, gender } = req.body;
    if (await User.findOne({ email })) throw new AppError('Cet email est déjà utilisé.', 409);

    const user = await User.create({ email, password, firstName, lastName, phone, role });
    if (role === 'patient') await Patient.create({ user: user._id, dateOfBirth, gender });

    res.status(201).json({ token: signToken(user.id, user.role), user });
  } catch (err) { next(err); }
};

export const login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email }).select('+password');
    if (!user || !(await user.comparePassword(password)))
      throw new AppError('Email ou mot de passe incorrect.', 401);
    if (!user.isActive) throw new AppError('Compte désactivé. Contactez l\'administration.', 403);

    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });
    res.json({ token: signToken(user.id, user.role), user });
  } catch (err) { next(err); }
};

export const getMe = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = await User.findById(req.user!.id)
      .populate('roleRef', 'name code color isSystem permissions');
    if (!user) throw new AppError('Utilisateur introuvable.', 404);
    res.json({ user });
  } catch (err) { next(err); }
};

export const changePassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!newPassword || newPassword.length < 8)
      throw new AppError('Le nouveau mot de passe doit comporter au moins 8 caractères.', 400);

    const user = await User.findById(req.user!.id).select('+password');
    if (!user) throw new AppError('Utilisateur introuvable.', 404);

    // Si mustChangePassword=false, le mot de passe actuel est requis
    if (!user.mustChangePassword) {
      if (!currentPassword) throw new AppError('Le mot de passe actuel est requis.', 400);
      if (!(await user.comparePassword(currentPassword)))
        throw new AppError('Mot de passe actuel incorrect.', 401);
    }

    user.password           = newPassword;
    user.mustChangePassword = false;
    await user.save();

    // Notification email (non bloquant)
    const settings   = await Settings.findOne();
    const clinicName = settings?.structureName ?? 'MediCare 360';
    sendPasswordChangedEmail(user.email, user.firstName, clinicName)
      .catch(err => console.error('Erreur envoi email:', err));

    res.json({ token: signToken(user.id, user.role), user, message: 'Mot de passe modifié.' });
  } catch (err) { next(err); }
};

export const updateMe = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const allowed = ['firstName', 'lastName', 'phone'];
    const update  = Object.fromEntries(Object.entries(req.body).filter(([k]) => allowed.includes(k)));
    const user    = await User.findByIdAndUpdate(req.user!.id, update, { new: true, runValidators: true })
      .populate('roleRef', 'name code color isSystem permissions');
    if (!user) throw new AppError('Utilisateur introuvable.', 404);
    res.json({ user });
  } catch (err) { next(err); }
};

export const uploadMyAvatar = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.file) throw new AppError('Aucun fichier reçu.', 400);
    const avatarPath = `/uploads/avatars/${req.file.filename}`;
    await User.findByIdAndUpdate(req.user!.id, { avatar: avatarPath });
    res.json({ avatar: avatarPath });
  } catch (err) { next(err); }
};

export const getUsers = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { search, role } = req.query;
    const filter: Record<string, unknown> = { role: { $ne: 'patient' } };
    if (role) filter.role = role;
    if (search) {
      const re = new RegExp(String(search), 'i');
      filter.$or = [{ firstName: re }, { lastName: re }, { email: re }] as unknown[];
    }
    const users = await User.find(filter).select('-password').sort({ createdAt: -1 });
    res.json({ users });
  } catch (err) { next(err); }
};

export const updateUser = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const allowed = ['firstName', 'lastName', 'phone', 'isActive', 'role', 'roleRef'];
    const update  = Object.fromEntries(
      Object.entries(req.body).filter(([k]) => allowed.includes(k))
    );
    const user = await User.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true })
      .populate('roleRef', 'name code color');
    if (!user) throw new AppError('Utilisateur introuvable.', 404);
    res.json({ user });
  } catch (err) { next(err); }
};
