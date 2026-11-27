import path from 'path';
import { Request, Response, NextFunction } from 'express';
import { User } from '../models/user.model';
import { Role } from '../models/role.model';
import { AppError } from '../middlewares/error.middleware';
import { sendWelcomeEmail, generateTempPassword } from '../services/email.service';
import { Settings } from '../models/settings.model';

const STAFF_POPULATE = 'roleRef';

// ── Admin : liste du personnel (non médecins, non patients) ───────────────────

export const getAllStaff = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { page = 1, limit = 50, search, roleId, isActive } = req.query;
    const skip   = (Number(page) - 1) * Number(limit);
    const filter: Record<string, unknown> = { role: 'staff' };

    if (search) {
      const re = new RegExp(String(search), 'i');
      filter.$or = [{ firstName: re }, { lastName: re }, { email: re }] as unknown[];
    }
    if (roleId)   filter.roleRef   = roleId;
    if (isActive === 'true')  filter.isActive = true;
    if (isActive === 'false') filter.isActive = false;

    const [staff, total] = await Promise.all([
      User.find(filter).populate(STAFF_POPULATE, 'name code color').sort({ createdAt: -1 }).skip(skip).limit(Number(limit)),
      User.countDocuments(filter),
    ]);

    res.json({ staff, total, page: Number(page), totalPages: Math.ceil(total / Number(limit)) });
  } catch (err) { next(err); }
};

// ── Admin : détail d'un membre du personnel ───────────────────────────────────

export const getStaffById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const member = await User.findOne({ _id: req.params.id, role: 'staff' })
      .populate('roleRef', 'name code color permissions');
    if (!member) throw new AppError('Personnel introuvable.', 404);
    res.json({ staff: member });
  } catch (err) { next(err); }
};

// ── Admin : créer un membre du personnel ──────────────────────────────────────

export const createStaff = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    // `position` et `driverLicense` sont saisis dans le même formulaire que
    // l'identité : sans eux ici, un chauffeur créé arrivait sans son poste ni
    // son permis, et il fallait rouvrir la fiche pour les enregistrer.
    const { email, firstName, lastName, phone, roleId, position, driverLicense } = req.body;

    if (!email || !firstName || !lastName || !roleId)
      throw new AppError('Champs obligatoires manquants.', 400);

    if (await User.findOne({ email })) throw new AppError('Cet email est déjà utilisé.', 409);

    const role = await Role.findById(roleId);
    if (!role) throw new AppError('Rôle introuvable.', 404);

    const settings   = await Settings.findOne();
    const clinicName = settings?.structureName ?? 'MediCare 360';

    const tempPassword = generateTempPassword();

    const member = await User.create({
      email, firstName, lastName, phone,
      role: 'staff',
      password: tempPassword,
      mustChangePassword: true,
      roleRef: roleId,
      ...(position      ? { position }      : {}),
      ...(driverLicense ? { driverLicense } : {}),
    });

    sendWelcomeEmail({ to: email, firstName, lastName, password: tempPassword, clinicName })
      .catch(err => console.error('Erreur envoi email personnel:', err));

    const populated = await User.findById(member._id).populate('roleRef', 'name code color');
    res.status(201).json({ staff: populated, tempPassword });
  } catch (err) { next(err); }
};

// ── Admin : mettre à jour un membre du personnel ──────────────────────────────

export const updateStaff = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const allowed = ['firstName', 'lastName', 'phone', 'roleRef', 'position', 'driverLicense'];
    const update  = Object.fromEntries(Object.entries(req.body).filter(([k]) => allowed.includes(k)));

    if (req.body.roleId) update.roleRef = req.body.roleId;

    const member = await User.findOneAndUpdate(
      { _id: req.params.id, role: 'staff' },
      update,
      { new: true, runValidators: true }
    ).populate('roleRef', 'name code color');

    if (!member) throw new AppError('Personnel introuvable.', 404);
    res.json({ staff: member });
  } catch (err) { next(err); }
};

// ── Admin : désactiver un membre du personnel ─────────────────────────────────

export const deleteStaff = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const member = await User.findOneAndUpdate(
      { _id: req.params.id, role: 'staff' },
      { isActive: false },
      { new: true }
    );
    if (!member) throw new AppError('Personnel introuvable.', 404);
    res.json({ message: 'Membre du personnel désactivé.' });
  } catch (err) { next(err); }
};

// ── Admin : liste des chauffeurs ──────────────────────────────────────────────

export const getDrivers = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const drivers = await User.find({ role: 'staff', position: { $in: ['Chauffeur','Ambulancier(ère)'] }, isActive: true })
      .select('firstName lastName phone position driverLicense').sort({ firstName: 1 });
    res.json({ drivers });
  } catch (err) { next(err); }
};

// ── Admin : réactiver un membre du personnel ──────────────────────────────────

export const reactivateStaff = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const member = await User.findOneAndUpdate(
      { _id: req.params.id, role: 'staff' },
      { isActive: true },
      { new: true }
    );
    if (!member) throw new AppError('Personnel introuvable.', 404);
    res.json({ message: 'Membre du personnel réactivé.' });
  } catch (err) { next(err); }
};

// ── Admin : upload avatar ─────────────────────────────────────────────────────

export const uploadStaffAvatar = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.file) throw new AppError('Aucun fichier reçu.', 400);
    const member = await User.findOne({ _id: req.params.id, role: 'staff' });
    if (!member) throw new AppError('Personnel introuvable.', 404);
    const avatarPath = `/uploads/avatars/${req.file.filename}`;
    await User.findByIdAndUpdate(req.params.id, { avatar: avatarPath });
    res.json({ avatar: avatarPath });
  } catch (err) { next(err); }
};

// ── Admin : renvoyer l'email de bienvenue ─────────────────────────────────────

export const resendStaffEmail = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const member = await User.findOne({ _id: req.params.id, role: 'staff' });
    if (!member) throw new AppError('Personnel introuvable.', 404);

    const settings   = await Settings.findOne();
    const clinicName = settings?.structureName ?? 'MediCare 360';
    const tempPassword = generateTempPassword();

    await User.findByIdAndUpdate(req.params.id, { password: tempPassword, mustChangePassword: true });
    await sendWelcomeEmail({
      to: member.email, firstName: member.firstName,
      lastName: member.lastName, password: tempPassword, clinicName,
    });

    res.json({ message: 'Email de bienvenue renvoyé.' });
  } catch (err) { next(err); }
};
