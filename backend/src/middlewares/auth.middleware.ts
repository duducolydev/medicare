import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { User, UserRole } from '../models/user.model';
import { Role, ModuleId, Action } from '../models/role.model';

interface JwtPayload { id: string; role: UserRole }

declare global {
  namespace Express {
    interface Request { user?: { id: string; role: UserRole; roleId?: string } }
  }
}

const COOKIE_NAME = 'mc_jwt';

export const authenticate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  // Déjà authentifié en amont (ex. guardModule) : pas de seconde vérification
  if (req.user) { next(); return; }

  // Cookie en priorité, puis Bearer token (rétrocompatibilité API externe)
  const token = req.cookies?.[COOKIE_NAME]
    ?? req.headers.authorization?.split(' ')[1];

  if (!token) { res.status(401).json({ message: 'Non authentifié.' }); return; }

  try {
    const { id, role } = jwt.verify(token, process.env.JWT_SECRET!) as JwtPayload;
    const user = await User.findById(id).select('isActive roleRef');
    if (!user?.isActive) { res.status(401).json({ message: 'Compte introuvable ou désactivé.' }); return; }
    req.user = { id, role, roleId: user.roleRef?.toString() };
    next();
  } catch {
    res.status(401).json({ message: 'Session expirée. Reconnectez-vous.' });
  }
};

export const authorize = (...roles: UserRole[]) =>
  (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ message: 'Accès refusé. Droits insuffisants.' });
      return;
    }
    next();
  };

export const checkPermission = (module: ModuleId, action: Action) =>
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (req.user?.role === 'admin') { next(); return; }

    const roleId = req.user?.roleId;
    if (!roleId) {
      res.status(403).json({ message: 'Aucun rôle assigné. Contactez l\'administration.' });
      return;
    }

    const roleDoc = await Role.findById(roleId);
    const perm    = roleDoc?.permissions.find(p => p.module === module);
    if (!perm?.actions.includes(action)) {
      res.status(403).json({ message: `Accès refusé : permission '${action}' sur '${module}' requise.` });
      return;
    }

    next();
  };
