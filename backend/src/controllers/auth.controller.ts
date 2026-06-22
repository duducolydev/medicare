import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import speakeasy from 'speakeasy';
import qrcode from 'qrcode';
import { User } from '../models/user.model';
import { Patient } from '../models/patient.model';
import { Settings } from '../models/settings.model';
import { PasswordResetToken } from '../models/password-reset-token.model';
import { AppError } from '../middlewares/error.middleware';
import { sendPasswordChangedEmail } from '../services/email.service';
import { sendPasswordResetEmail } from '../services/email.service';
import { audit } from '../services/audit.service';

// ── Cookies ───────────────────────────────────────────────────────────────────

const COOKIE_NAME    = 'mc_jwt';
const COOKIE_2FA     = 'mc_2fa_pending';
const COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

function setCookie(res: Response, token: string): void {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure:   process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge:   COOKIE_MAX_AGE,
    path:     '/',
  });
}

function clearCookie(res: Response): void {
  res.clearCookie(COOKIE_NAME, { path: '/' });
}

// ── Tokens JWT ────────────────────────────────────────────────────────────────

function signToken(id: string, role: string): string {
  return jwt.sign({ id, role }, process.env.JWT_SECRET!, {
    expiresIn: '7d',
  } as jwt.SignOptions);
}

function signTempToken(id: string): string {
  return jwt.sign({ id, scope: '2fa_pending' }, process.env.JWT_SECRET!, {
    expiresIn: '5m',
  } as jwt.SignOptions);
}

// ── Register ──────────────────────────────────────────────────────────────────

export const register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { email, password, firstName, lastName, phone, role = 'patient', dateOfBirth, gender } = req.body;
    if (await User.findOne({ email })) throw new AppError('Cet email est déjà utilisé.', 409);

    const user = await User.create({ email, password, firstName, lastName, phone, role });
    if (role === 'patient') await Patient.create({ user: user._id, dateOfBirth, gender });

    setCookie(res, signToken(user.id, user.role));
    res.status(201).json({ user });
  } catch (err) { next(err); }
};

// ── Login ─────────────────────────────────────────────────────────────────────

export const login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email }).select('+password +twoFactorSecret +twoFactorEnabled');

    if (!user || !(await user.comparePassword(password))) {
      await audit({ req, action: 'LOGIN_FAILED', resource: 'Auth', userEmail: email, success: false,
        details: 'Email ou mot de passe incorrect' });
      throw new AppError('Email ou mot de passe incorrect.', 401);
    }
    if (!user.isActive) throw new AppError('Compte désactivé. Contactez l\'administration.', 403);

    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    // Si 2FA activé → token temporaire, pas de cookie final
    if (user.twoFactorEnabled) {
      const tempToken = signTempToken(user.id);
      res.cookie(COOKIE_2FA, tempToken, {
        httpOnly: true,
        secure:   process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge:   5 * 60 * 1000,
        path:     '/',
      });
      res.json({ requiresTwoFactor: true });
      return;
    }

    setCookie(res, signToken(user.id, user.role));
    await audit({ req, action: 'LOGIN', resource: 'Auth', userId: user.id, userEmail: user.email, role: user.role });
    await user.populate('roleRef', 'name code color isSystem permissions');
    res.json({ user });
  } catch (err) { next(err); }
};

// ── Logout ────────────────────────────────────────────────────────────────────

export const logout = async (req: Request, res: Response): Promise<void> => {
  await audit({ req, action: 'LOGOUT', resource: 'Auth' });
  clearCookie(res);
  res.clearCookie(COOKIE_2FA, { path: '/' });
  res.json({ message: 'Déconnexion réussie.' });
};

// ── Get Me ────────────────────────────────────────────────────────────────────

export const getMe = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = await User.findById(req.user!.id)
      .populate('roleRef', 'name code color isSystem permissions');
    if (!user) throw new AppError('Utilisateur introuvable.', 404);
    res.json({ user });
  } catch (err) { next(err); }
};

// ── Change Password ───────────────────────────────────────────────────────────

export const changePassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!newPassword || newPassword.length < 8)
      throw new AppError('Le nouveau mot de passe doit comporter au moins 8 caractères.', 400);

    const user = await User.findById(req.user!.id).select('+password');
    if (!user) throw new AppError('Utilisateur introuvable.', 404);

    if (!user.mustChangePassword) {
      if (!currentPassword) throw new AppError('Le mot de passe actuel est requis.', 400);
      if (!(await user.comparePassword(currentPassword)))
        throw new AppError('Mot de passe actuel incorrect.', 401);
    }

    user.password           = newPassword;
    user.mustChangePassword = false;
    await user.save();

    // Renouvelle le cookie avec un nouveau token
    setCookie(res, signToken(user.id, user.role));

    const settings   = await Settings.findOne();
    const clinicName = settings?.structureName ?? 'MediCare 360';
    sendPasswordChangedEmail(user.email, user.firstName, clinicName)
      .catch(err => console.error('Erreur envoi email:', err));

    await audit({ req, action: 'PASSWORD_RESET', resource: 'Auth' });
    res.json({ user, message: 'Mot de passe modifié.' });
  } catch (err) { next(err); }
};

// ── Update Me ─────────────────────────────────────────────────────────────────

export const updateMe = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const allowed = ['firstName', 'lastName', 'phone'];
    const update  = Object.fromEntries(Object.entries(req.body).filter(([k]) => allowed.includes(k)));
    const user    = await User.findByIdAndUpdate(req.user!.id, update, { new: true, runValidators: true })
      .populate('roleRef', 'name code color isSystem permissions');
    if (!user) throw new AppError('Utilisateur introuvable.', 404);
    await audit({ req, action: 'UPDATE', resource: 'User', resourceId: user.id });
    res.json({ user });
  } catch (err) { next(err); }
};

// ── Upload Avatar ─────────────────────────────────────────────────────────────

export const uploadMyAvatar = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.file) throw new AppError('Aucun fichier reçu.', 400);
    const avatarPath = `/uploads/avatars/${req.file.filename}`;
    await User.findByIdAndUpdate(req.user!.id, { avatar: avatarPath });
    res.json({ avatar: avatarPath });
  } catch (err) { next(err); }
};

// ── Get Users ─────────────────────────────────────────────────────────────────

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

// ── Update User (admin) ───────────────────────────────────────────────────────

export const updateUser = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const allowed = ['firstName', 'lastName', 'phone', 'isActive', 'role', 'roleRef'];
    const update  = Object.fromEntries(Object.entries(req.body).filter(([k]) => allowed.includes(k)));
    const user    = await User.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true })
      .populate('roleRef', 'name code color');
    if (!user) throw new AppError('Utilisateur introuvable.', 404);
    await audit({ req, action: 'UPDATE', resource: 'User', resourceId: req.params.id });
    res.json({ user });
  } catch (err) { next(err); }
};

// ── Forgot Password ───────────────────────────────────────────────────────────

export const forgotPassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { email } = req.body;
    const user      = await User.findOne({ email: email?.toLowerCase() });

    // Toujours renvoyer 200 pour ne pas révéler l'existence du compte
    if (!user) { res.json({ message: 'Si cet email existe, un lien de réinitialisation a été envoyé.' }); return; }

    // Invalider les anciens tokens
    await PasswordResetToken.deleteMany({ userId: user._id });

    const rawToken  = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    await PasswordResetToken.create({
      userId:    user._id,
      tokenHash,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000), // 30 min
    });

    const settings   = await Settings.findOne();
    const clinicName = settings?.structureName ?? 'MediCare 360';
    const resetUrl   = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/reset-password/${rawToken}`;

    sendPasswordResetEmail({ to: user.email, firstName: user.firstName, resetUrl, clinicName })
      .catch(err => console.error('Erreur envoi email reset:', err));

    res.json({ message: 'Si cet email existe, un lien de réinitialisation a été envoyé.' });
  } catch (err) { next(err); }
};

// ── Reset Password ────────────────────────────────────────────────────────────

export const resetPassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { token, newPassword } = req.body;
    if (!token || !newPassword || newPassword.length < 8)
      throw new AppError('Token et nouveau mot de passe (min 8 caractères) requis.', 400);

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const record    = await PasswordResetToken.findOne({ tokenHash, usedAt: { $exists: false } });

    if (!record || record.expiresAt < new Date())
      throw new AppError('Lien de réinitialisation invalide ou expiré.', 400);

    const user = await User.findById(record.userId);
    if (!user || !user.isActive) throw new AppError('Utilisateur introuvable ou désactivé.', 404);

    user.password           = newPassword;
    user.mustChangePassword = false;
    await user.save();

    record.usedAt = new Date();
    await record.save();

    setCookie(res, signToken(user.id, user.role));
    await audit({ req, action: 'PASSWORD_RESET', resource: 'Auth', userId: user.id, userEmail: user.email });
    res.json({ user, message: 'Mot de passe réinitialisé avec succès.' });
  } catch (err) { next(err); }
};

// ── 2FA : Setup (génération secret + QR) ─────────────────────────────────────

export const setup2FA = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user     = await User.findById(req.user!.id);
    if (!user) throw new AppError('Utilisateur introuvable.', 404);

    const settings   = await Settings.findOne();
    const clinicName = settings?.structureName ?? 'MediCare 360';

    const secret = speakeasy.generateSecret({
      name:   `${clinicName} (${user.email})`,
      issuer: clinicName,
      length: 20,
    });

    // Stocker le secret temporairement (pas encore activé)
    await User.findByIdAndUpdate(user._id, { twoFactorSecret: secret.base32 });

    const qrDataUrl = await qrcode.toDataURL(secret.otpauth_url!);
    res.json({ secret: secret.base32, qrCode: qrDataUrl });
  } catch (err) { next(err); }
};

// ── 2FA : Activation (vérifie le premier code) ───────────────────────────────

export const enable2FA = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { code } = req.body;
    const user     = await User.findById(req.user!.id).select('+twoFactorSecret');
    if (!user || !user.twoFactorSecret) throw new AppError('Commencez d\'abord la configuration 2FA.', 400);

    const valid = speakeasy.totp.verify({
      secret:   user.twoFactorSecret,
      encoding: 'base32',
      token:    String(code),
      window:   1,
    });
    if (!valid) throw new AppError('Code invalide. Vérifiez l\'heure de votre appareil.', 400);

    await User.findByIdAndUpdate(user._id, { twoFactorEnabled: true });
    await audit({ req, action: '2FA_ENABLED', resource: 'Auth' });
    res.json({ message: 'Authentification à deux facteurs activée.' });
  } catch (err) { next(err); }
};

// ── 2FA : Désactivation ───────────────────────────────────────────────────────

export const disable2FA = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { code } = req.body;
    const user     = await User.findById(req.user!.id).select('+twoFactorSecret +twoFactorEnabled');
    if (!user || !user.twoFactorEnabled) throw new AppError('La 2FA n\'est pas activée.', 400);

    const valid = speakeasy.totp.verify({
      secret:   user.twoFactorSecret!,
      encoding: 'base32',
      token:    String(code),
      window:   1,
    });
    if (!valid) throw new AppError('Code invalide.', 400);

    await User.findByIdAndUpdate(user._id, { twoFactorEnabled: false, twoFactorSecret: null });
    await audit({ req, action: '2FA_DISABLED', resource: 'Auth' });
    res.json({ message: 'Authentification à deux facteurs désactivée.' });
  } catch (err) { next(err); }
};

// ── 2FA : Vérification du code lors du login ──────────────────────────────────

export const verify2FA = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { code } = req.body;
    const tempToken = req.cookies[COOKIE_2FA];
    if (!tempToken) throw new AppError('Session 2FA expirée. Reconnectez-vous.', 401);

    let payload: { id: string; scope: string };
    try {
      payload = jwt.verify(tempToken, process.env.JWT_SECRET!) as { id: string; scope: string };
    } catch {
      throw new AppError('Session 2FA invalide. Reconnectez-vous.', 401);
    }
    if (payload.scope !== '2fa_pending') throw new AppError('Token invalide.', 401);

    const user = await User.findById(payload.id).select('+twoFactorSecret +twoFactorEnabled');
    if (!user || !user.isActive) throw new AppError('Utilisateur introuvable.', 404);

    const valid = speakeasy.totp.verify({
      secret:   user.twoFactorSecret!,
      encoding: 'base32',
      token:    String(code),
      window:   1,
    });
    if (!valid) {
      await audit({ req, action: 'LOGIN_FAILED', resource: 'Auth', userId: user.id, userEmail: user.email,
        success: false, details: 'Code 2FA invalide' });
      throw new AppError('Code incorrect. Réessayez.', 401);
    }

    res.clearCookie(COOKIE_2FA, { path: '/' });
    setCookie(res, signToken(user.id, user.role));

    const populated = await User.findById(user._id).populate('roleRef', 'name code color isSystem permissions');
    await audit({ req, action: 'LOGIN', resource: 'Auth', userId: user.id, userEmail: user.email, role: user.role });
    res.json({ user: populated });
  } catch (err) { next(err); }
};

// ── Socket Token (court-vécu, pour auth Socket.IO) ────────────────────────────

export const getSocketToken = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = await User.findById(req.user!.id).select('firstName lastName avatar role');
    if (!user) throw new AppError('Utilisateur introuvable.', 404);
    const socketToken = jwt.sign(
      { id: user._id.toString(), firstName: user.firstName, lastName: user.lastName, avatar: user.avatar, role: user.role },
      process.env.JWT_SECRET!,
      { expiresIn: '2h' }
    );
    res.json({ socketToken });
  } catch (err) { next(err); }
};
