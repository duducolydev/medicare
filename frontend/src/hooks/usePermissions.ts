import { useAuth } from '../context/AuthContext';
import { RoleAction } from '../types';

/**
 * Expose les permissions du rôle détaillé de l'utilisateur connecté.
 * Les admins ont toujours toutes les permissions.
 */
export function usePermissions() {
  const { user, hasPermission } = useAuth();

  const isAdmin  = user?.role === 'admin';
  const roleRef  = user?.roleRef ?? null;

  const canView   = (module: string) => hasPermission(module, 'view');
  const canCreate = (module: string) => hasPermission(module, 'create');
  const canEdit   = (module: string) => hasPermission(module, 'edit');
  const canDelete = (module: string) => hasPermission(module, 'delete');
  const canExport = (module: string) => hasPermission(module, 'export');

  return { isAdmin, roleRef, hasPermission, canView, canCreate, canEdit, canDelete, canExport };
}
