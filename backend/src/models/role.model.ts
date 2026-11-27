import mongoose, { Document, Schema } from 'mongoose';

export const PERMISSION_MODULES = [
  { id: 'dashboard',       label: 'Tableau de bord'      },
  { id: 'patients',        label: 'Patients (DPE)'       },
  { id: 'agenda',          label: 'Agenda & RDV'         },
  { id: 'consultations',   label: 'Consultations'        },
  { id: 'teleconsultation',label: 'Téléconsultation'     },
  { id: 'admissions',      label: 'Bureau des entrées'   },
  { id: 'hospitalisation', label: 'Hospitalisation'      },
  { id: 'urgences',        label: 'Urgences'             },
  { id: 'pharmacie',       label: 'Pharmacie & Stock'    },
  { id: 'laboratoire',     label: 'Laboratoire'          },
  { id: 'imagerie',        label: 'Imagerie médicale'    },
  { id: 'soins',           label: 'Soins infirmiers'     },
  { id: 'facturation',     label: 'Facturation'          },
  { id: 'paiements',       label: 'Paiements'            },
  { id: 'assurances',      label: 'Assurances'           },
  { id: 'approvisionnement', label: 'Approvisionnement'  },
  { id: 'personnel',       label: 'Personnel RH'         },
  { id: 'planning',        label: 'Planning & Gardes'    },
  { id: 'conges',          label: 'Congés & Absences'    },
  { id: 'analytique',      label: 'Analytique'           },
  { id: 'rapports',        label: 'Rapports'             },
  { id: 'messagerie',      label: 'Messagerie interne'   },
  { id: 'bloc',            label: 'Bloc opératoire'      },
  { id: 'maternite',       label: 'Maternité'            },
  { id: 'comptabilite',    label: 'Comptabilité'         },
  { id: 'qualite',         label: 'Qualité & Incidents'  },
  { id: 'equipements',     label: 'Équipements'          },
  { id: 'transport',       label: 'Transport'            },
  { id: 'morgue',          label: 'Morgue'               },
  { id: 'settings',        label: 'Paramètres'           },
  { id: 'users',           label: 'Utilisateurs'         },
] as const;

export type ModuleId = typeof PERMISSION_MODULES[number]['id'];
export type Action   = 'view' | 'create' | 'edit' | 'delete' | 'export';

export interface IPermission { module: ModuleId; actions: Action[] }

export interface IRole extends Document {
  name:        string;
  code:        string;
  description?:string;
  color:       string;
  isSystem:    boolean;
  permissions: IPermission[];
  permissionsVersion: number;
}

const ALL: Action[]      = ['view','create','edit','delete','export'];
const READ_ONLY: Action[] = ['view'];
const NO_DELETE: Action[] = ['view','create','edit'];
const DECLARE: Action[]   = ['view','create']; // ex. déclarer un incident, demander un transport

const allModules = (actions: Action[]): IPermission[] =>
  PERMISSION_MODULES.map(m => ({ module: m.id as ModuleId, actions }));

export const DEFAULT_ROLES = [
  {
    name: 'Administrateur', code: 'admin', color: '#1E40AF', isSystem: true,
    description: 'Accès complet à tous les modules',
    permissions: allModules(ALL),
  },
  {
    name: 'Médecin', code: 'doctor', color: '#0D9488', isSystem: true,
    description: 'Accès clinique complet',
    permissions: [
      { module: 'dashboard',       actions: READ_ONLY },
      { module: 'patients',        actions: NO_DELETE },
      { module: 'agenda',          actions: NO_DELETE },
      { module: 'consultations',   actions: NO_DELETE },
      { module: 'teleconsultation',actions: NO_DELETE },
      { module: 'admissions',      actions: NO_DELETE },
      { module: 'hospitalisation', actions: NO_DELETE },
      { module: 'urgences',        actions: NO_DELETE },
      { module: 'pharmacie',       actions: READ_ONLY },
      { module: 'laboratoire',     actions: NO_DELETE },
      { module: 'imagerie',        actions: NO_DELETE },
      { module: 'soins',           actions: NO_DELETE },
      { module: 'facturation',     actions: READ_ONLY },
      { module: 'analytique',      actions: READ_ONLY },
      { module: 'rapports',        actions: ['view','export'] },
      { module: 'messagerie',      actions: NO_DELETE },
      { module: 'conges',          actions: NO_DELETE },
      { module: 'bloc',            actions: NO_DELETE },
      { module: 'maternite',       actions: NO_DELETE },
      { module: 'qualite',         actions: DECLARE },
      { module: 'equipements',     actions: READ_ONLY },
      { module: 'transport',       actions: DECLARE },
      { module: 'morgue',          actions: READ_ONLY },
    ] as IPermission[],
  },
  {
    name: 'Infirmier / Infirmière', code: 'nurse', color: '#7C3AED', isSystem: true,
    description: 'Soins infirmiers, patients, agenda',
    permissions: [
      { module: 'dashboard',     actions: READ_ONLY },
      { module: 'patients',      actions: ['view','edit'] as Action[] },
      { module: 'agenda',        actions: READ_ONLY },
      { module: 'consultations', actions: READ_ONLY },
      { module: 'admissions',    actions: READ_ONLY },
      { module: 'hospitalisation',actions: NO_DELETE },
      { module: 'soins',         actions: ALL },
      { module: 'pharmacie',     actions: READ_ONLY },
      { module: 'laboratoire',   actions: READ_ONLY },
      { module: 'messagerie',    actions: NO_DELETE },
      { module: 'conges',        actions: NO_DELETE },
      { module: 'bloc',          actions: READ_ONLY },
      { module: 'maternite',     actions: NO_DELETE },
      { module: 'qualite',       actions: DECLARE },
      { module: 'equipements',   actions: READ_ONLY },
      { module: 'transport',     actions: DECLARE },
    ] as IPermission[],
  },
  {
    name: 'Secrétaire médicale', code: 'secretary', color: '#DB2777', isSystem: true,
    description: 'Accueil, agenda, facturation',
    permissions: [
      { module: 'dashboard',    actions: READ_ONLY },
      { module: 'patients',     actions: ['view','create','edit'] as Action[] },
      { module: 'agenda',       actions: ALL },
      { module: 'admissions',   actions: ALL },
      { module: 'facturation',  actions: NO_DELETE },
      { module: 'paiements',    actions: NO_DELETE },
      { module: 'assurances',   actions: NO_DELETE },
      { module: 'messagerie',   actions: NO_DELETE },
      { module: 'conges',       actions: NO_DELETE },
      { module: 'qualite',      actions: DECLARE },
      { module: 'transport',    actions: DECLARE },
    ] as IPermission[],
  },
  {
    name: 'Caissier / Caissière', code: 'cashier', color: '#D97706', isSystem: true,
    description: 'Facturation, paiements, assurances',
    permissions: [
      { module: 'dashboard',   actions: READ_ONLY },
      { module: 'patients',    actions: READ_ONLY },
      { module: 'admissions',  actions: NO_DELETE },
      { module: 'facturation', actions: ALL },
      { module: 'paiements',   actions: ALL },
      { module: 'assurances',  actions: ALL },
      { module: 'rapports',    actions: ['view','export'] as Action[] },
      { module: 'messagerie',  actions: NO_DELETE },
      { module: 'conges',      actions: NO_DELETE },
      { module: 'comptabilite',actions: NO_DELETE },
      { module: 'qualite',     actions: DECLARE },
    ] as IPermission[],
  },
  {
    name: 'Pharmacien / Pharmacienne', code: 'pharmacist', color: '#059669', isSystem: true,
    description: 'Pharmacie et stock',
    permissions: [
      { module: 'dashboard', actions: READ_ONLY },
      { module: 'patients',   actions: READ_ONLY },
      { module: 'pharmacie',  actions: ALL },
      { module: 'messagerie', actions: NO_DELETE },
      { module: 'conges',     actions: NO_DELETE },
      { module: 'qualite',    actions: DECLARE },
    ] as IPermission[],
  },
  {
    name: 'Laborantin / Laborantine', code: 'lab_tech', color: '#0891B2', isSystem: true,
    description: 'Laboratoire et analyses',
    permissions: [
      { module: 'dashboard',   actions: READ_ONLY },
      { module: 'patients',    actions: READ_ONLY },
      { module: 'laboratoire', actions: ALL },
      { module: 'messagerie',  actions: NO_DELETE },
      { module: 'conges',      actions: NO_DELETE },
      { module: 'qualite',     actions: DECLARE },
      { module: 'equipements', actions: READ_ONLY },
    ] as IPermission[],
  },
  {
    name: 'Chauffeur / Ambulancier', code: 'driver', color: '#6B7280', isSystem: true,
    description: 'Transport sanitaire — aucun accès au dossier médical',
    permissions: [
      { module: 'dashboard',  actions: READ_ONLY },
      { module: 'transport',  actions: NO_DELETE },
      { module: 'messagerie', actions: NO_DELETE },
      { module: 'conges',     actions: NO_DELETE },
      { module: 'qualite',    actions: DECLARE },
    ] as IPermission[],
  },
];

const roleSchema = new Schema<IRole>(
  {
    name:        { type: String, required: true },
    code:        { type: String, required: true, unique: true, lowercase: true },
    description: String,
    color:       { type: String, default: '#1E40AF' },
    isSystem:    { type: Boolean, default: false },
    permissions: [{
      module:  { type: String, required: true },
      actions: [{ type: String, enum: ['view','create','edit','delete','export'] }],
    }],
    // Version du jeu de modules connu de ce rôle (sert aux migrations)
    permissionsVersion: { type: Number, default: 1 },
  },
  { timestamps: true }
);

export const Role = mongoose.model<IRole>('Role', roleSchema);

// ── Migration des rôles existants ─────────────────────────────────────────────

/**
 * Modules entrés dans la matrice au fil des versions. Chaque palier n'est
 * appliqué qu'aux rôles qui ne l'ont pas encore vu, ce qui évite de réécrire
 * des droits qu'un administrateur aurait volontairement retirés.
 */
const MODULES_BY_VERSION: Record<number, ModuleId[]> = {
  2: ['bloc', 'maternite', 'comptabilite', 'qualite', 'equipements', 'transport', 'morgue'],
  3: ['admissions'],
};
export const PERMISSIONS_VERSION = 3;

/**
 * Ajoute aux rôles existants les modules apparus dans la matrice, une seule fois
 * (les retraits faits ensuite par l'admin sont respectés).
 *  - rôles système : droits par défaut de DEFAULT_ROLES ;
 *  - rôles personnalisés : on conserve l'accès qu'ils avaient avant (voir/créer/modifier),
 *    à revoir par l'admin dans Paramètres → Rôles.
 */
export async function syncRolePermissions(): Promise<void> {
  const roles = await Role.find({ permissionsVersion: { $lt: PERMISSIONS_VERSION } });
  for (const role of roles) {
    const def = DEFAULT_ROLES.find(d => d.code === role.code);
    for (const [version, modules] of Object.entries(MODULES_BY_VERSION)) {
      if (role.permissionsVersion >= Number(version)) continue;
      for (const module of modules) {
        if (role.permissions.some(p => p.module === module)) continue;
        const actions = def
          ? def.permissions.find(p => p.module === module)?.actions
          : NO_DELETE;
        if (actions?.length) role.permissions.push({ module, actions: [...actions] });
      }
    }
    role.permissionsVersion = PERMISSIONS_VERSION;
    await role.save();
  }
  if (roles.length) console.log(`🔐 Permissions mises à jour pour ${roles.length} rôle(s)`);
}
