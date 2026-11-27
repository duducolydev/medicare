import { useAuth } from '../context/AuthContext';
import { permissionIdOf, isGuardedModule } from '../lib/permissions';
import type { AppModules } from '../context/SettingsContext';
import type { RoleAction } from '../types';

type ModuleKey = keyof AppModules | string;

/**
 * Permissions du rôle détaillé de l'utilisateur connecté.
 *
 * À utiliser pour afficher ou masquer une action, à la place d'un test sur
 * `user.role` : un rôle « Caissier » avec tous les droits sur la Facturation
 * doit voir les mêmes boutons qu'un administrateur sur cet écran, et une
 * secrétaire à qui on a retiré la Qualité ne doit plus voir les siens plutôt
 * que de récolter un 403 au clic.
 *
 * Les règles suivies sont celles du backend (`access.middleware.ts`) :
 *  - un administrateur passe toujours ;
 *  - un utilisateur sans rôle détaillé n'est pas restreint ;
 *  - un module hors matrice n'est pas restreint non plus.
 */
export function usePermissions() {
  const { user, hasPermission } = useAuth();

  const isAdmin = user?.role === 'admin';

  const can = (module: ModuleKey, action: RoleAction): boolean => {
    if (!user) return false;
    if (isAdmin) return true;
    if (!isGuardedModule(module)) return true;
    return hasPermission(permissionIdOf(module), action);
  };

  return {
    isAdmin,
    role:      user?.role ?? null,
    roleName:  user?.roleRef?.name ?? null,
    roleRef:   user?.roleRef ?? null,
    can,
    canView:   (module: ModuleKey) => can(module, 'view'),
    canCreate: (module: ModuleKey) => can(module, 'create'),
    canEdit:   (module: ModuleKey) => can(module, 'edit'),
    canDelete: (module: ModuleKey) => can(module, 'delete'),
    canExport: (module: ModuleKey) => can(module, 'export'),
    /** Écrire au sens large : créer ou modifier. */
    canWrite:  (module: ModuleKey) => can(module, 'create') || can(module, 'edit'),
    hasPermission,
  };
}
