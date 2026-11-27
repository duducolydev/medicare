import type { AppModules } from '../context/SettingsContext';
import type { RoleAction } from '../types';

/**
 * Correspondance entre les clés de modules de l'interface et les identifiants
 * de la matrice de permissions du backend.
 *
 * Elle vivait en double dans `ModuleGuard`, donc invisible depuis les pages :
 * les écrans se rabattaient sur `user.role === 'admin'` et affichaient des
 * actions que le serveur refusait ensuite en 403.
 */

/** Clés dont le nom diffère entre l'interface et la matrice. */
const PERMISSION_KEY: Partial<Record<string, string>> = {
  dpe:             'patients',
  soinsInfirmiers: 'soins',
};

/**
 * Modules présents dans la matrice de permissions. Un module absent n'est régi
 * que par son interrupteur dans Paramètres → Modules.
 */
export const PERMISSION_MODULES = new Set([
  'dashboard', 'patients', 'agenda', 'consultations', 'teleconsultation',
  'admissions', 'hospitalisation', 'urgences', 'pharmacie', 'laboratoire', 'imagerie',
  'soins', 'facturation', 'paiements', 'assurances', 'approvisionnement',
  'personnel', 'planning', 'conges', 'analytique', 'rapports', 'messagerie',
  'bloc', 'maternite', 'comptabilite', 'qualite', 'equipements', 'transport', 'morgue',
  'settings', 'users',
]);

/** Identifiant de permission correspondant à une clé de module de l'interface. */
export const permissionIdOf = (module: keyof AppModules | string): string =>
  PERMISSION_KEY[module as string] ?? (module as string);

/** Le module est-il soumis à la matrice ? */
export const isGuardedModule = (module: keyof AppModules | string): boolean =>
  PERMISSION_MODULES.has(permissionIdOf(module));

export type { RoleAction };
