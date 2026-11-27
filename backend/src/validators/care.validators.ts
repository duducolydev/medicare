import {
  z, id, optionalId, text, optionalText, money, count,
  dateString, optionalDate, enumOf, optionalEnum, listQuery,
} from './common';

/**
 * Entrées des modules de soins : soins infirmiers, bloc opératoire,
 * maternité, morgue.
 *
 * Ces modules écrivent dans le dossier du patient ou engagent l'état civil
 * (certificat de décès, remise de corps) : les bornes physiologiques et les
 * dates sont vérifiées ici, les règles de disponibilité (case libre, salle
 * non occupée) restent dans les contrôleurs, qui seuls voient la base.
 */

// ══ Soins infirmiers ═════════════════════════════════════════════════════════

/**
 * Constantes relevées au lit du patient. Les bornes rejettent la faute de
 * frappe (un pouls à 1 200, une saturation à 980) sans gêner les valeurs
 * pathologiques réelles, qui restent larges à dessein.
 */
export const createVitalSignSchema = z.object({
  bloodPressure:    optionalText('La tension', 20),
  heartRate:        count('Le pouls', { min: 10, max: 300 }).optional(),
  temperature:      z.coerce.number().min(25, 'La température est invraisemblable.').max(45, 'La température est invraisemblable.').optional(),
  oxygenSaturation: count('La saturation', { min: 10, max: 100 }).optional(),
  respiratoryRate:  count('La fréquence respiratoire', { min: 1, max: 80 }).optional(),
  bloodGlucose:     z.coerce.number().min(0, 'La glycémie est invraisemblable.').max(50, 'La glycémie est invraisemblable.').optional(),
  painLevel:        count('Le niveau de douleur', { min: 0, max: 10 }).optional(),
  notes:            optionalText('Les notes'),
  recordedAt:       optionalDate('L\'heure du relevé'),
}).strict();

const CARE_TASK_TYPES  = ['medicament', 'pansement', 'perfusion', 'injection', 'hygiene', 'mobilisation', 'alimentation', 'autre'] as const;
const CARE_TASK_STATUS = ['planifie', 'fait', 'manque', 'annule'] as const;

export const createCareTaskSchema = z.object({
  type:        enumOf('Le type de soin', CARE_TASK_TYPES),
  label:       text('L\'intitulé du soin', 300),
  scheduledAt: dateString('L\'heure prévue'),
  notes:       optionalText('Les notes'),
}).strict();

export const updateCareTaskSchema = z.object({
  type:        optionalEnum('Le type de soin', CARE_TASK_TYPES),
  label:       optionalText('L\'intitulé du soin', 300),
  scheduledAt: optionalDate('L\'heure prévue'),
  status:      optionalEnum('Le statut', CARE_TASK_STATUS),
  notes:       optionalText('Les notes'),
}).strict();

export const createTransmissionSchema = z.object({
  department: id('Le service'),
  admission:  optionalId('Le séjour'),
  content:    text('La transmission', 5_000),
  priority:   optionalEnum('La priorité', ['normale', 'urgente'] as const),
}).strict();

export const admissionIdParam = z.object({ admissionId: id('L\'identifiant du séjour') });

// ══ Bloc opératoire ══════════════════════════════════════════════════════════

const OR_STATUS     = ['available', 'maintenance', 'reserved'] as const;
const INTERV_STATUS = ['scheduled', 'in-progress', 'completed', 'cancelled', 'postponed'] as const;
const INTERV_PRIO   = ['elective', 'urgent', 'emergency'] as const;
const ANESTHESIA    = ['general', 'local', 'spinal', 'epidural', 'none'] as const;

/** Le code de la salle est attribué par le serveur (BO-01, BO-02…). */
export const createOperatingRoomSchema = z.object({
  name:      text('Le nom de la salle', 120),
  specialty: optionalText('La spécialité', 120),
  equipment: optionalText('L\'équipement', 1_000),
  floor:     optionalText('L\'étage', 40),
  notes:     optionalText('Les notes', 1_000),
  status:    optionalEnum('Le statut', OR_STATUS),
  isActive:  z.coerce.boolean().optional(),
}).strict();

export const updateOperatingRoomSchema = z.object({
  name:      optionalText('Le nom de la salle', 120),
  code:      optionalText('Le code de la salle', 20),
  specialty: optionalText('La spécialité', 120),
  equipment: optionalText('L\'équipement', 1_000),
  floor:     optionalText('L\'étage', 40),
  notes:     optionalText('Les notes', 1_000),
  status:    optionalEnum('Le statut', OR_STATUS),
  isActive:  z.coerce.boolean().optional(),
}).strict();

export const createInterventionSchema = z.object({
  patient:           id('Le patient'),
  surgeon:           id('Le chirurgien'),
  anesthesiologist:  optionalId('L\'anesthésiste'),
  assistants:        z.array(id('Un assistant')).max(10).optional(),
  interventionType:  text('Le type d\'intervention', 200),
  room:              id('La salle'),
  scheduledAt:       dateString('La date programmée'),
  estimatedDuration: count('La durée estimée', { min: 5, max: 1_440 }),
  priority:          optionalEnum('La priorité', INTERV_PRIO),
  anesthesiaType:    optionalEnum('Le type d\'anesthésie', ANESTHESIA),
  status:            optionalEnum('Le statut', INTERV_STATUS),
  preOpNotes:        optionalText('Les notes pré-opératoires'),
  fee:               money('Les honoraires', { min: 0 }).optional(),
}).strict();

export const updateInterventionSchema = z.object({
  patient:           optionalId('Le patient'),
  surgeon:           optionalId('Le chirurgien'),
  anesthesiologist:  optionalId('L\'anesthésiste'),
  assistants:        z.array(id('Un assistant')).max(10).optional(),
  interventionType:  optionalText('Le type d\'intervention', 200),
  room:              optionalId('La salle'),
  scheduledAt:       optionalDate('La date programmée'),
  estimatedDuration: count('La durée estimée', { min: 5, max: 1_440 }).optional(),
  status:            optionalEnum('Le statut', INTERV_STATUS),
  priority:          optionalEnum('La priorité', INTERV_PRIO),
  anesthesiaType:    optionalEnum('Le type d\'anesthésie', ANESTHESIA),
  preOpNotes:        optionalText('Les notes pré-opératoires'),
  postOpNotes:       optionalText('Le compte rendu opératoire'),
  complications:     optionalText('Les complications'),
  actualStartAt:     optionalDate('L\'heure d\'entrée en salle'),
  actualEndAt:       optionalDate('L\'heure de sortie de salle'),
  fee:               money('Les honoraires', { min: 0 }).optional(),
}).strict();

export const operatingRoomIdParam = z.object({ roomId: id('L\'identifiant de la salle') });

// ══ Maternité ════════════════════════════════════════════════════════════════

const RISK_LEVELS      = ['low', 'medium', 'high'] as const;
const PREGNANCY_STATUS = ['active', 'delivered', 'lost', 'transferred'] as const;
const DELIVERY_TYPES   = ['vaginal', 'cesarean', 'forceps', 'vacuum'] as const;
const DELIVERY_STATUS  = ['in-progress', 'completed'] as const;
const BLOOD_GROUPS     = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;

/**
 * `ddr` (dernières règles) commande le terme : une date postérieure à la date
 * prévue d'accouchement est une inversion de saisie.
 */
export const createPregnancySchema = z.object({
  patient:        id('La patiente'),
  ddr:            dateString('La date des dernières règles'),
  dpa:            dateString('La date prévue d\'accouchement'),
  gravida:        count('Le nombre de grossesses', { min: 1, max: 25 }).optional(),
  para:           count('Le nombre d\'accouchements', { min: 0, max: 25 }).optional(),
  bloodGroup:     optionalEnum('Le groupe sanguin', BLOOD_GROUPS),
  riskLevel:      optionalEnum('Le niveau de risque', RISK_LEVELS),
  riskNotes:      optionalText('Les facteurs de risque'),
  status:         optionalEnum('Le statut', PREGNANCY_STATUS),
  assignedDoctor: optionalId('Le médecin référent'),
  cpnCount:       count('Le nombre de consultations prénatales', { min: 0, max: 40 }).optional(),
  notes:          optionalText('Les notes'),
}).strict().refine(
  v => new Date(v.ddr as any).getTime() <= new Date(v.dpa as any).getTime(),
  { message: 'La date des dernières règles est postérieure au terme prévu.' },
);

export const updatePregnancySchema = z.object({
  ddr:            optionalDate('La date des dernières règles'),
  dpa:            optionalDate('La date prévue d\'accouchement'),
  gravida:        count('Le nombre de grossesses', { min: 1, max: 25 }).optional(),
  para:           count('Le nombre d\'accouchements', { min: 0, max: 25 }).optional(),
  bloodGroup:     optionalEnum('Le groupe sanguin', BLOOD_GROUPS),
  riskLevel:      optionalEnum('Le niveau de risque', RISK_LEVELS),
  riskNotes:      optionalText('Les facteurs de risque'),
  status:         optionalEnum('Le statut', PREGNANCY_STATUS),
  assignedDoctor: optionalId('Le médecin référent'),
  cpnCount:       count('Le nombre de consultations prénatales', { min: 0, max: 40 }).optional(),
  notes:          optionalText('Les notes'),
}).strict();

/** Apgar est coté sur 10, à une et à cinq minutes de vie. */
export const createDeliverySchema = z.object({
  pregnancy:     id('La grossesse'),
  patient:       id('La patiente'),
  deliveryDate:  dateString('La date d\'accouchement'),
  deliveryType:  enumOf('Le mode d\'accouchement', DELIVERY_TYPES),
  doctor:        id('Le médecin'),
  status:        optionalEnum('Le statut', DELIVERY_STATUS),
  babyGender:    optionalEnum('Le sexe du nouveau-né', ['male', 'female'] as const),
  babyWeight:    z.coerce.number().min(200, 'Le poids de naissance est invraisemblable.').max(7_000, 'Le poids de naissance est invraisemblable.').optional(),
  babyHeight:    z.coerce.number().min(15, 'La taille de naissance est invraisemblable.').max(70, 'La taille de naissance est invraisemblable.').optional(),
  apgar1:        count('Le score d\'Apgar à 1 minute', { min: 0, max: 10 }).optional(),
  apgar5:        count('Le score d\'Apgar à 5 minutes', { min: 0, max: 10 }).optional(),
  complications: optionalText('Les complications'),
  notes:         optionalText('Les notes'),
  fee:           money('Les honoraires', { min: 0 }).optional(),
}).strict();

export const updateDeliverySchema = z.object({
  deliveryDate:  optionalDate('La date d\'accouchement'),
  deliveryType:  optionalEnum('Le mode d\'accouchement', DELIVERY_TYPES),
  status:        optionalEnum('Le statut', DELIVERY_STATUS),
  doctor:        optionalId('Le médecin'),
  babyGender:    optionalEnum('Le sexe du nouveau-né', ['male', 'female'] as const),
  babyWeight:    z.coerce.number().min(200, 'Le poids de naissance est invraisemblable.').max(7_000, 'Le poids de naissance est invraisemblable.').optional(),
  babyHeight:    z.coerce.number().min(15, 'La taille de naissance est invraisemblable.').max(70, 'La taille de naissance est invraisemblable.').optional(),
  apgar1:        count('Le score d\'Apgar à 1 minute', { min: 0, max: 10 }).optional(),
  apgar5:        count('Le score d\'Apgar à 5 minutes', { min: 0, max: 10 }).optional(),
  complications: optionalText('Les complications'),
  notes:         optionalText('Les notes'),
  fee:           money('Les honoraires', { min: 0 }).optional(),
}).strict();

// ══ Morgue ═══════════════════════════════════════════════════════════════════

const CIRCUMSTANCES = ['natural', 'accidental', 'undetermined', 'judicial'] as const;
const BODY_GENDERS  = ['M', 'F', 'unknown'] as const;

/**
 * Le front envoie tantôt `patient`, tantôt `patientId` ; le contrôleur accepte
 * les deux et le schéma fait de même, plutôt que de rejeter un appel qui
 * fonctionnait.
 */
export const admitBodySchema = z.object({
  lastName:               text('Le nom', 120),
  firstName:              text('Le prénom', 120),
  gender:                 optionalEnum('Le sexe', BODY_GENDERS),
  dateOfBirth:            optionalDate('La date de naissance'),
  dateOfDeath:            dateString('La date de décès'),
  circumstance:           optionalEnum('Les circonstances du décès', CIRCUMSTANCES),
  causeOfDeath:           optionalText('La cause du décès', 500),
  slot:                   text('L\'emplacement (case)', 40),
  deathCertificateNumber: optionalText('Le numéro de certificat de décès', 60),
  notes:                  optionalText('Les notes'),
  patient:                optionalId('Le dossier patient'),
  patientId:              optionalId('Le dossier patient'),
  doctorDeclarant:        optionalId('Le médecin déclarant'),
  doctorDeclarantId:      optionalId('Le médecin déclarant'),
  emergency:              optionalId('Le passage aux urgences'),
  emergencyId:            optionalId('Le passage aux urgences'),
}).strict();

export const updateBodySchema = z.object({
  lastName:               optionalText('Le nom', 120),
  firstName:              optionalText('Le prénom', 120),
  gender:                 optionalEnum('Le sexe', BODY_GENDERS),
  dateOfBirth:            optionalDate('La date de naissance'),
  dateOfDeath:            optionalDate('La date de décès'),
  circumstance:           optionalEnum('Les circonstances du décès', CIRCUMSTANCES),
  causeOfDeath:           optionalText('La cause du décès', 500),
  slot:                   optionalText('L\'emplacement (case)', 40),
  deathCertificateNumber: optionalText('Le numéro de certificat de décès', 60),
  notes:                  optionalText('Les notes'),
  patient:                optionalId('Le dossier patient'),
  patientId:              optionalId('Le dossier patient'),
  doctorDeclarant:        optionalId('Le médecin déclarant'),
  doctorDeclarantId:      optionalId('Le médecin déclarant'),
}).strict();

/** La remise d'un corps se fait à une personne nommée : la trace est exigée. */
export const releaseBodySchema = z.object({
  releasedTo: text('Le nom de la personne à qui le corps est remis', 200),
}).strict();

export const transferBodySchema = z.object({
  transferredTo: text('L\'établissement de destination', 200),
}).strict();

// ══ Filtres de liste ═════════════════════════════════════════════════════════

export const careListQuery = listQuery.extend({
  status:     z.string().max(40).optional(),
  department: optionalId('Le service'),
  admission:  optionalId('Le séjour'),
  patient:    optionalId('Le patient'),
});
