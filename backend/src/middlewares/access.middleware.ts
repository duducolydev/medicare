import { Request, Response, NextFunction } from 'express';
import { Role, ModuleId, Action } from '../models/role.model';
import { Settings } from '../models/settings.model';
import { authenticate } from './auth.middleware';

/**
 * Contrôle d'accès par module, appliqué au niveau de chaque préfixe d'API.
 *
 *  1. Module désactivé dans Paramètres → écritures refusées (les lectures restent
 *     possibles pour ne pas casser les modules qui en dépendent).
 *  2. Matrice de permissions du rôle détaillé (Paramètres → Rôles) :
 *     GET → view · POST → create (edit si la cible est un document existant)
 *     PUT/PATCH → edit · DELETE → delete.
 *     `readAlso` / `writeAlso` listent les modules qui consomment légitimement
 *     ces données (ex. la Facturation lit les analyses du Labo).
 *
 * Les admins passent toujours. Les patients ne sont pas concernés par la matrice :
 * leurs accès sont restreints par `authorize` et par les contrôles d'appartenance
 * dans les contrôleurs. Le rôle général (admin/doctor/staff) défini par
 * `authorize` sur chaque route reste un plafond.
 */

export interface GuardOptions {
  /** Clé dans settings.modules permettant de désactiver le module */
  settingsKey?: string;
  /** Modules dont la permission « voir » suffit pour lire */
  readAlso?: ModuleId[];
  /**
   * Restreint `readAlso` aux requêtes remplissant cette condition.
   * Passer `patientScoped` pour les données cliniques : un module voisin n'y
   * accède alors que patient par patient, jamais à la totalité du module.
   */
  readAlsoWhen?: (req: Request) => boolean;
  /** Modules dont la permission d'écriture suffit pour écrire */
  writeAlso?: ModuleId[];
  /** Lecture publique (sans authentification) */
  publicRead?: boolean;
  /** Lecture ouverte à tout membre du personnel connecté (données de référence) */
  staffRead?: boolean;
  /** Chemins exemptés (ex. /me : profil personnel) */
  skip?: (req: Request) => boolean;
}

/**
 * Requête limitée à un patient : `?patient=<id>` ou chemin `/patient/<id>`.
 * C'est le seul cas où un module voisin a besoin de lire ces données
 * (la Facturation consulte les analyses d'un patient, pas tout le Laboratoire).
 */
export const patientScoped = (req: Request): boolean =>
  typeof req.query.patient === 'string' && req.query.patient.length > 0
  || /\/patients?\/[0-9a-f]{24}/i.test(req.path);

const LABELS: Record<string, string> = {
  dpe: 'Dossier patient', agenda: 'Agenda', consultations: 'Consultations', urgences: 'Urgences',
  laboratoire: 'Laboratoire', pharmacie: 'Pharmacie', facturation: 'Facturation', analytique: 'Analytique',
  paiements: 'Paiements', assurances: 'Assurances', admissions: 'Bureau des entrées', rapports: 'Rapports',
  planning: 'Planning', hospitalisation: 'Hospitalisation', approvisionnement: 'Approvisionnement',
  soinsInfirmiers: 'Soins infirmiers', conges: 'Congés', imagerie: 'Imagerie', qualite: 'Qualité',
  morgue: 'Morgue', equipements: 'Équipements', bloc: 'Bloc opératoire', maternite: 'Maternité',
  comptabilite: 'Comptabilité', transport: 'Transport', messagerie: 'Messagerie', personnel: 'Personnel',
};

// ── Caches courts (évite une requête DB par appel) ────────────────────────────

const TTL_MS = 10_000;
let modulesCache: { at: number; modules: Record<string, boolean> } | null = null;
const roleCache = new Map<string, { at: number; perms: Map<string, Action[]> | null }>();

/** À appeler après modification des paramètres ou d'un rôle. */
export function invalidateAccessCache(): void {
  modulesCache = null;
  roleCache.clear();
}

async function getEnabledModules(): Promise<Record<string, boolean>> {
  if (modulesCache && Date.now() - modulesCache.at < TTL_MS) return modulesCache.modules;
  const settings = await Settings.findOne().select('modules').lean();
  const modules  = ((settings as any)?.modules ?? {}) as Record<string, boolean>;
  modulesCache = { at: Date.now(), modules };
  return modules;
}

async function getRolePermissions(roleId: string): Promise<Map<string, Action[]> | null> {
  const cached = roleCache.get(roleId);
  if (cached && Date.now() - cached.at < TTL_MS) return cached.perms;
  const role  = await Role.findById(roleId).select('permissions').lean();
  const perms = role ? new Map(role.permissions.map(p => [p.module as string, p.actions])) : null;
  roleCache.set(roleId, { at: Date.now(), perms });
  return perms;
}

function actionFor(req: Request): Action {
  switch (req.method) {
    case 'GET': case 'HEAD': return 'view';
    case 'PUT': case 'PATCH': return 'edit';
    case 'DELETE': return 'delete';
    // POST sur un document existant (/:id/pay, /:id/receive…) = modification
    default: return /\/[0-9a-f]{24}(\/|$)/i.test(req.path) ? 'edit' : 'create';
  }
}

const runAuthenticate = (req: Request, res: Response): Promise<boolean> =>
  new Promise(resolve => {
    let passed = false;
    authenticate(req, res, () => { passed = true; resolve(true); })
      .then(() => { if (!passed) resolve(false); })
      .catch(() => resolve(false));
  });

export const guardModule = (module: ModuleId, opts: GuardOptions = {}) =>
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (req.method === 'OPTIONS' || opts.skip?.(req)) { next(); return; }

      const action = actionFor(req);
      if (action === 'view' && opts.publicRead) { next(); return; }

      if (!req.user && !(await runAuthenticate(req, res))) return; // 401 déjà envoyé
      const user = req.user!;

      // 1. Module désactivé → plus d'écriture
      if (opts.settingsKey && action !== 'view') {
        const modules = await getEnabledModules();
        if (modules[opts.settingsKey] === false) {
          res.status(403).json({ message: `Le module ${LABELS[opts.settingsKey] ?? opts.settingsKey} est désactivé.` });
          return;
        }
      }

      // 2. Portail patient fermé : plus aucun accès aux données pour les comptes patients
      //    (le garde côté interface ne protège que l'affichage)
      if (user.role === 'patient') {
        const modules = await getEnabledModules();
        if (modules.portailPatient === false) {
          res.status(403).json({ message: 'Le portail patient n\'est pas disponible actuellement.' });
          return;
        }
        next(); return;
      }

      // 3. Matrice de permissions
      if (user.role === 'admin') { next(); return; }
      if (action === 'view' && opts.staffRead) { next(); return; }
      if (!user.roleId) { next(); return; } // aligné sur le frontend : pas de rôle détaillé = pas de restriction

      const perms = await getRolePermissions(user.roleId);
      if (!perms) {
        res.status(403).json({ message: 'Rôle introuvable. Contactez l\'administration.' });
        return;
      }
      // Le module lui-même d'abord, puis les modules voisins autorisés
      if (perms.get(module)?.includes(action)) { next(); return; }

      const neighbours = action === 'view' ? opts.readAlso : opts.writeAlso;
      if (neighbours?.length) {
        const scopeOk = action !== 'view' || (opts.readAlsoWhen?.(req) ?? true);
        if (scopeOk && neighbours.some(m => perms.get(m)?.includes(action))) { next(); return; }
      }

      res.status(403).json({ message: `Accès refusé : permission « ${action} » requise sur le module ${module}.` });
    } catch (err) { next(err); }
  };
