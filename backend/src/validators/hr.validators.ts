import {
  z, id, optionalId, text, optionalText, count,
  dateString, optionalDate, enumOf, optionalEnum, email, optionalPhone, idParam, listQuery,
} from './common';

/**
 * Entrées des modules de ressources humaines : congés, planning des gardes,
 * personnel, services.
 *
 * Les règles qui demandent la base restent dans les contrôleurs : chevauchement
 * de gardes, congé déjà approuvé sur la même journée, solde de congés. Ici, la
 * forme — et les deux inversions de dates qui passaient sans bruit.
 */

// ══ Congés & absences ════════════════════════════════════════════════════════

const LEAVE_TYPES  = ['conge_paye', 'maladie', 'sans_solde', 'maternite_paternite', 'formation', 'autre'] as const;
const LEAVE_STATUS = ['en_attente', 'approuve', 'refuse', 'annule'] as const;

/**
 * `staffId` n'est honoré que pour un administrateur (le contrôleur le vérifie) :
 * un agent ne peut pas déposer une demande au nom d'un autre.
 */
export const createLeaveSchema = z.object({
  type:      enumOf('Le type de congé', LEAVE_TYPES),
  startDate: dateString('La date de début'),
  endDate:   dateString('La date de fin'),
  reason:    optionalText('Le motif', 500),
  staffId:   optionalId('Le membre du personnel'),
}).strict().refine(
  v => new Date(v.startDate as any).getTime() <= new Date(v.endDate as any).getTime(),
  { message: 'La date de fin doit suivre la date de début.' },
);

export const updateLeaveSchema = z.object({
  type:      optionalEnum('Le type de congé', LEAVE_TYPES),
  startDate: optionalDate('La date de début'),
  endDate:   optionalDate('La date de fin'),
  reason:    optionalText('Le motif', 500),
  status:    optionalEnum('Le statut', LEAVE_STATUS),
}).strict();

export const leaveStatusSchema = z.object({
  status:     enumOf('Le statut', LEAVE_STATUS),
  reviewNote: optionalText('L\'avis', 500),
}).strict();

export const leaveIdParam = idParam('L\'identifiant de la demande de congé');

// ══ Planning & gardes ════════════════════════════════════════════════════════

const SHIFT_TYPES = ['garde', 'consultation', 'astreinte', 'repos'] as const;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

const timeField = (label: string) =>
  z.string({ required_error: `${label} est requise.`, invalid_type_error: `${label} est invalide.` })
    .regex(HHMM, `${label} doit être au format HH:MM.`);

/**
 * Une garde est bornée par deux heures de la même journée : `endTime` après
 * `startTime`. Le contrôleur le vérifiait déjà ; c'est répété ici pour que le
 * message parte avant la moindre lecture en base.
 */
export const createShiftSchema = z.object({
  staffId:      id('Le membre du personnel'),
  staffRole:    optionalEnum('Le rôle', ['doctor', 'staff'] as const),
  departmentId: optionalId('Le service'),
  date:         dateString('La date'),
  startTime:    timeField('L\'heure de début'),
  endTime:      timeField('L\'heure de fin'),
  type:         enumOf('Le type de vacation', SHIFT_TYPES),
  notes:        optionalText('Les notes', 500),
}).strict().refine(v => v.startTime < v.endTime, {
  message: 'L\'heure de fin doit suivre l\'heure de début.',
});

export const updateShiftSchema = z.object({
  departmentId: optionalId('Le service'),
  date:         optionalDate('La date'),
  startTime:    timeField('L\'heure de début').optional(),
  endTime:      timeField('L\'heure de fin').optional(),
  type:         optionalEnum('Le type de vacation', SHIFT_TYPES),
  notes:        optionalText('Les notes', 500),
}).strict().refine(
  v => !v.startTime || !v.endTime || v.startTime < v.endTime,
  { message: 'L\'heure de fin doit suivre l\'heure de début.' },
);

export const shiftIdParam = idParam('L\'identifiant de la vacation');

// ══ Personnel ════════════════════════════════════════════════════════════════

/**
 * Permis de conduire, renseigné pour les postes de chauffeur : le module
 * Transport s'en sert pour vérifier qu'un conducteur affecté est habilité.
 */
const driverLicense = z.object({
  number:     optionalText('Le numéro de permis', 60),
  category:   optionalText('La catégorie de permis', 20),
  expiryDate: optionalDate('La date d\'expiration du permis'),
}).strip().optional();

/**
 * Le mot de passe provisoire est produit par le serveur et envoyé par courriel :
 * le client ne fournit que l'identité, le rôle et le poste.
 */
export const createStaffSchema = z.object({
  email:         email(),
  firstName:     text('Le prénom', 80),
  lastName:      text('Le nom', 80),
  phone:         optionalPhone(),
  roleId:        id('Le rôle'),
  position:      optionalText('La fonction', 120),
  driverLicense,
}).strict();

export const updateStaffSchema = z.object({
  firstName:     optionalText('Le prénom', 80),
  lastName:      optionalText('Le nom', 80),
  phone:         optionalPhone(),
  roleId:        optionalId('Le rôle'),
  roleRef:       optionalId('Le rôle'),
  position:      optionalText('La fonction', 120),
  driverLicense,
}).strict();

export const staffIdParam = idParam('L\'identifiant du membre du personnel');

// ══ Services ═════════════════════════════════════════════════════════════════

export const createDepartmentSchema = z.object({
  name:        text('Le nom du service', 120),
  code:        text('Le code du service', 40),
  icon:        optionalText('L\'icône', 60),
  description: optionalText('La description'),
  headDoctor:  optionalId('Le chef de service'),
  capacity:    count('La capacité', { min: 0, max: 10_000 }).optional(),
  floor:       optionalText('L\'étage', 40),
  phone:       optionalPhone(),
  isActive:    z.coerce.boolean().optional(),
}).strict();

export const updateDepartmentSchema = createDepartmentSchema.partial();

export const departmentIdParam = idParam('L\'identifiant du service');

// ══ Filtres de liste ═════════════════════════════════════════════════════════

export const hrListQuery = listQuery.extend({
  status:     z.string().max(40).optional(),
  type:       z.string().max(40).optional(),
  staff:      optionalId('Le membre du personnel'),
  department: optionalId('Le service'),
});
