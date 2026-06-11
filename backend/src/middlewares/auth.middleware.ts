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

export const authenticate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) { res.status(401).json({ message: 'Non authentifié. Token manquant.' }); return; }

  try {
    const { id, role } = jwt.verify(token, process.env.JWT_SECRET!) as JwtPayload;
    const user = await User.findById(id).select('isActive roleRef');
    if (!user?.isActive) { res.status(401).json({ message: 'Compte introuvable ou désactivé.' }); return; }
    req.user = { id, role, roleId: user.roleRef?.toString() };
    next();
  } catch {
    res.status(401).json({ message: 'Token invalide ou expiré.' });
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

// Vérifie qu'un utilisateur a la permission module/action dans son rôle détaillé.
// Les admins passent toujours. Les autres rôles sont vérifiés contre roleRef.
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
