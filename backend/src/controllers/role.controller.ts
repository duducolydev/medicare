import { Request, Response, NextFunction } from 'express';
import { Role, DEFAULT_ROLES, IPermission, PERMISSIONS_VERSION } from '../models/role.model';
import { AppError } from '../middlewares/error.middleware';
import { invalidateAccessCache } from '../middlewares/access.middleware';

export const getRoles = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const roles = await Role.find().sort({ isSystem: -1, name: 1 });
    res.json({ roles });
  } catch (err) { next(err); }
};

export const createRole = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (await Role.findOne({ code: req.body.code })) throw new AppError('Ce code de rôle existe déjà.', 409);
    const role = await Role.create({ ...req.body, isSystem: false, permissionsVersion: PERMISSIONS_VERSION });
    invalidateAccessCache();
    res.status(201).json({ role });
  } catch (err) { next(err); }
};

export const updateRole = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const role = await Role.findById(req.params.id);
    if (!role) throw new AppError('Rôle introuvable.', 404);
    if (role.isSystem && req.body.code && req.body.code !== role.code)
      throw new AppError('Le code d\'un rôle système ne peut pas être modifié.', 400);
    Object.assign(role, req.body, { permissionsVersion: PERMISSIONS_VERSION });
    await role.save();
    invalidateAccessCache();   // les permissions modifiées doivent s'appliquer tout de suite
    res.json({ role });
  } catch (err) { next(err); }
};

export const deleteRole = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const role = await Role.findById(req.params.id);
    if (!role) throw new AppError('Rôle introuvable.', 404);
    if (role.isSystem) throw new AppError('Les rôles système ne peuvent pas être supprimés.', 403);
    await role.deleteOne();
    invalidateAccessCache();
    res.json({ message: 'Rôle supprimé.' });
  } catch (err) { next(err); }
};

// Réinitialise les permissions d'un rôle système à sa définition par défaut
export const resetRoleToDefault = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const role = await Role.findById(req.params.id);
    if (!role) throw new AppError('Rôle introuvable.', 404);
    if (!role.isSystem) throw new AppError('Seuls les rôles système peuvent être réinitialisés.', 400);

    const defaultDef = DEFAULT_ROLES.find(r => r.code === role.code);
    if (!defaultDef) throw new AppError('Configuration par défaut introuvable pour ce rôle.', 404);

    role.permissions = defaultDef.permissions as IPermission[];
    role.permissionsVersion = PERMISSIONS_VERSION;
    await role.save();
    invalidateAccessCache();
    res.json({ role, message: 'Rôle réinitialisé aux valeurs par défaut.' });
  } catch (err) { next(err); }
};
