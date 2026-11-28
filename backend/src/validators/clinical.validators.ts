import {
  z, id, optionalId, text, optionalText, money, optionalMoney, count, percent,
  dateString, optionalDate, enumOf, optionalEnum, email, optionalPhone, idParam, listQuery,
} from './common';

/**
 * Entrées des modules cliniques.
 *
 * Priorité donnée aux routes qui écrivent dans le dossier du patient ou
 * déplacent du stock : une constante aberrante, un lit inexistant ou une
 * quantité négative y sont bien plus coûteux qu'ailleurs.
 */

// ── Formes partagées ──────────────────────────────────────────────────────────

/**
 * Constantes vitales, bornées à des valeurs humainement possibles : une
 * tension à 900 ou une température à 65 °C vient d'une faute de frappe, et
 * passait jusqu'ici dans le dossier.
 */
const vitals = z.object({
  bloodPressure:    optionalText('La tension', 20),
  heartRate:        count('Le pouls', { min: 10, max: 300 }).optional(),
  temperature:      z.coerce.number().min(25, 'La température est invraisemblable.').max(45, 'La température est invraisemblable.').optional(),
  oxygenSaturation: count('La saturation', { min: 10, max: 100 }).optional(),
  weight:           z.coerce.number().min(0.3, 'Le poids est invraisemblable.').max(400, 'Le poids est invraisemblable.').optional(),
  height:           z.coerce.number().min(20, 'La taille est invraisemblable.').max(260, 'La taille est invraisemblable.').optional(),
  bloodGlucose:     z.coerce.number().min(0, 'La glycémie est invraisemblable.').max(50, 'La glycémie est invraisemblable.').optional(),
}).strip().optional();

const address = z.object({
  street:  optionalText('La rue', 200),
  city:    optionalText('La ville', 100),
  region:  optionalText('La région', 100),
  country: optionalText('Le pays', 100),
}).strip().optional();

const emergencyContact = z.object({
  name:         optionalText('Le nom du contact', 120),
  phone:        optionalText('Le téléphone du contact', 30),
  relationship: optionalText('Le lien', 60),
}).strip().optional();

const insuranceBlock = z.object({
  provider:   optionalText('L\'organisme', 120),
  memberId:   optionalText('Le numéro d\'adhérent', 60),
  coverage:   percent('Le taux de couverture').optional(),
  expiryDate: optionalDate('La date d\'expiration'),
  insurer:    optionalId('L\'organisme payeur'),
}).strip().optional();

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
const GENDERS      = ['M', 'F', 'other'] as const;

// ── Patients ──────────────────────────────────────────────────────────────────

export const createPatientSchema = z.object({
  email:             email(),
  firstName:         text('Le prénom', 80),
  lastName:          text('Le nom', 80),
  phone:             optionalPhone(),
  dateOfBirth:       dateString('La date de naissance'),
  gender:            enumOf('Le sexe', GENDERS),
  bloodGroup:        optionalEnum('Le groupe sanguin', BLOOD_GROUPS),
  allergies:         z.array(text('Une allergie', 120)).max(50).optional(),
  chronicConditions: z.array(text('Un antécédent', 200)).max(50).optional(),
  doctors:           z.array(id('Un médecin')).max(20).optional(),
  notes:             optionalText('Les notes'),
  insurance:         insuranceBlock,
  address,
  emergencyContact,
  isVip:             z.coerce.boolean().optional(),
}).strict();

export const updatePatientSchema = z.object({
  firstName:         optionalText('Le prénom', 80),
  lastName:          optionalText('Le nom', 80),
  phone:             optionalPhone(),
  bloodGroup:        optionalEnum('Le groupe sanguin', BLOOD_GROUPS),
  allergies:         z.array(text('Une allergie', 120)).max(50).optional(),
  chronicConditions: z.array(text('Un antécédent', 200)).max(50).optional(),
  doctors:           z.array(id('Un médecin')).max(20).optional(),
  notes:             optionalText('Les notes'),
  insurance:         insuranceBlock,
  address,
  emergencyContact,
  isVip:             z.coerce.boolean().optional(),
}).strict();

/** Le patient ne corrige que ses coordonnées. */
export const updateMyPatientSchema = z.object({
  firstName: optionalText('Le prénom', 80),
  lastName:  optionalText('Le nom', 80),
  phone:     optionalPhone(),
  address,
  emergencyContact,
}).strict();

export const patientIdParam = idParam('L\'identifiant du patient');

// ── Rendez-vous ───────────────────────────────────────────────────────────────

const APPOINTMENT_TYPES   = ['in-person', 'teleconsultation'] as const;
const APPOINTMENT_STATUS  = ['pending', 'confirmed', 'completed', 'cancelled', 'no-show'] as const;
const APPOINTMENT_PAYMENT = ['pending', 'paid', 'reimbursed', 'failed'] as const;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

const timeField = (label: string) =>
  z.string({ required_error: `${label} est requise.` }).regex(HHMM, `${label} doit être au format HH:MM.`);

/**
 * La création passait l'intégralité du corps à `Appointment.create` : tout
 * champ du modèle était donc assignable depuis l'extérieur, y compris le
 * statut de paiement.
 */
export const createAppointmentSchema = z.object({
  patient:     id('Le patient'),
  doctor:      id('Le médecin'),
  department:  optionalId('Le service'),
  date:        dateString('La date du rendez-vous'),
  startTime:   timeField('L\'heure de début'),
  endTime:     timeField('L\'heure de fin'),
  type:        optionalEnum('Le type de rendez-vous', APPOINTMENT_TYPES),
  status:      optionalEnum('Le statut', APPOINTMENT_STATUS),
  motif:       text('Le motif', 300),
  notes:       optionalText('Les notes'),
  fee:         optionalMoney('Le tarif', { min: 0 }),
  paymentStatus: optionalEnum('Le statut de paiement', APPOINTMENT_PAYMENT),
  paymentMethod: optionalEnum('Le moyen de paiement', ['cash', 'orange-money', 'wave', 'insurance', 'card'] as const),
}).strict().refine(v => v.startTime < v.endTime, {
  message: 'L\'heure de fin doit suivre l\'heure de début.',
});

export const updateAppointmentSchema = z.object({
  date:        optionalDate('La date du rendez-vous'),
  startTime:   timeField('L\'heure de début').optional(),
  endTime:     timeField('L\'heure de fin').optional(),
  type:        optionalEnum('Le type de rendez-vous', APPOINTMENT_TYPES),
  motif:       optionalText('Le motif', 300),
  notes:       optionalText('Les notes'),
  fee:         optionalMoney('Le tarif', { min: 0 }),
  paymentStatus: optionalEnum('Le statut de paiement', APPOINTMENT_PAYMENT),
  paymentMethod: optionalEnum('Le moyen de paiement', ['cash', 'orange-money', 'wave', 'insurance', 'card'] as const),
  teleconsultLink: optionalText('Le lien de téléconsultation', 500),
}).strict();

export const appointmentStatusSchema = z.object({
  status:          enumOf('Le statut', APPOINTMENT_STATUS),
  cancelledReason: optionalText('Le motif d\'annulation', 300),
}).strict();

// ── Consultations ─────────────────────────────────────────────────────────────

const prescription = z.object({
  medication:   optionalText('Le médicament', 200),
  dosage:       optionalText('La posologie', 120),
  frequency:    optionalText('La fréquence', 120),
  duration:     optionalText('La durée', 120),
  instructions: optionalText('Les instructions', 300),
  drug:         optionalId('Le médicament au catalogue'),
  quantity:     count('La quantité', { min: 0, max: 10_000 }).optional(),
}).strip();

export const createConsultationSchema = z.object({
  appointmentId:  optionalId('Le rendez-vous'),
  patientId:      optionalId('Le patient'),
  doctorId:       optionalId('Le médecin'),
  vitals,
  symptoms:       optionalText('Les symptômes'),
  chiefComplaint: optionalText('Le motif de consultation', 500),
  examination:    optionalText('L\'examen clinique'),
  diagnosis:      optionalText('Le diagnostic', 500),
  treatment:      optionalText('Le traitement'),
  notes:          optionalText('Les notes'),
  followUpDate:   optionalDate('La date de suivi'),
  type:           optionalEnum('Le type', ['consultation', 'follow-up', 'exam', 'teleconsultation', 'emergency'] as const),
  prescriptions:  z.array(prescription).max(50).optional(),
  isConfidential: z.coerce.boolean().optional(),
}).strict();

export const updateConsultationSchema = createConsultationSchema.partial();

export const ratingSchema = z.object({
  score:   count('La note', { min: 1, max: 5 }),
  comment: optionalText('Le commentaire', 1_000),
}).strict();

// ── Urgences ──────────────────────────────────────────────────────────────────

/**
 * Valeurs reprises du modèle, et non devinées : un passage attend, est pris en
 * charge, puis sort. Les libellés ici avaient été inventés (`in-care`,
 * `observation`, `domicile`…) et refusaient en 400 ce que l'écran envoie
 * réellement — la prise en charge et l'orientation vers le domicile étaient
 * devenues impossibles.
 */
const EMERGENCY_STATUS = ['waiting', 'in-progress', 'discharged'] as const;
const ORIENTATIONS = ['hospitalisation', 'consultation', 'sortie', 'transfert', 'deces'] as const;

export const createEmergencySchema = z.object({
  patientName:   text('Le nom du patient', 160),
  patientAge:    count('L\'âge', { min: 0, max: 130 }).optional(),
  patientGender: optionalEnum('Le sexe', ['M', 'F'] as const),
  triageLevel:   count('Le niveau de triage', { min: 1, max: 5 }),
  motif:         text('Le motif', 300),
  vitals,
  notes:         optionalText('Les notes'),
  linkedPatient: optionalId('Le dossier patient'),
}).strict();

export const updateEmergencySchema = z.object({
  status:                optionalEnum('Le statut', EMERGENCY_STATUS),
  triageLevel:           count('Le niveau de triage', { min: 1, max: 5 }).optional(),
  vitals,
  assignedDoctor:        optionalId('Le médecin'),
  department:            optionalId('Le service'),
  // Horodatages du parcours : posés par l'agent, qui saisit l'heure réelle
  // plutôt que celle de l'enregistrement.
  takenInChargeAt:       optionalDate('L\'heure de prise en charge'),
  dischargedAt:          optionalDate('L\'heure de sortie'),
  orientation:           optionalEnum('L\'orientation', ORIENTATIONS),
  departmentDestination: optionalId('Le service de destination'),
  diagnosisRetenu:       optionalText('Le diagnostic retenu', 500),
  ordonnanceSortie:      optionalText('L\'ordonnance de sortie'),
  notes:                 optionalText('Les notes'),
  linkedPatient:         optionalId('Le dossier patient'),
}).strict();

export const convertEmergencySchema = z.object({
  email:     email(),
  skipEmail: z.coerce.boolean().optional(),
}).strict();

// ── Laboratoire ───────────────────────────────────────────────────────────────

export const createLabRequestSchema = z.object({
  patientId:      id('Le patient'),
  doctorId:       id('Le médecin'),
  consultationId: optionalId('La consultation'),
  emergencyId:    optionalId('Le passage aux urgences'),
  urgency:        optionalEnum('L\'urgence', ['routine', 'urgent', 'stat'] as const),
  clinicalInfo:   optionalText('Les informations cliniques'),
  testIds:        z.array(id('Une analyse')).min(1, 'Indiquez au moins une analyse.').max(60),
  notes:          optionalText('Les notes'),
}).strict();

export const updateLabRequestSchema = z.object({
  // Statuts réels du modèle : une demande naît « requested », le prélèvement
  // la fait passer à « sample-collected ».
  status: optionalEnum('Le statut', ['requested', 'sample-collected', 'in-progress', 'completed', 'cancelled'] as const),
  notes:  optionalText('Les notes'),
}).strict();

export const labResultsSchema = z.object({
  results: z.array(z.object({
    // Le contrôleur repère l'analyse par sa position dans la demande
    testIndex:    count('L\'analyse', { min: 0, max: 200 }),
    value:        text('Le résultat', 200),
    numericValue: z.coerce.number().optional(),
    isAbnormal:   z.coerce.boolean().optional(),
    flag:         optionalEnum('Le signalement', ['H', 'L', 'HH', 'LL', 'POS', 'NEG'] as const),
    comment:      optionalText('Le commentaire', 500),
  }).strip()).min(1, 'Aucun résultat à enregistrer.').max(60),
}).strict();

// ── Pharmacie ─────────────────────────────────────────────────────────────────

export const createBatchSchema = z.object({
  drugId:         id('Le médicament'),
  batchNumber:    text('Le numéro de lot', 60),
  expirationDate: dateString('La date de péremption'),
  quantity:       count('La quantité', { min: 1, max: 1_000_000 }),
  unitCostPrice:  money('Le prix d\'achat', { min: 0 }),
  unitSalePrice:  money('Le prix de vente', { min: 0 }),
  supplier:       optionalText('Le fournisseur', 160),
}).strict();

/** Une dispensation déplace du stock : les quantités sont strictement positives. */
export const dispenseSchema = z.object({
  patientId:      id('Le patient'),
  items: z.array(z.object({
    drugId:   id('Le médicament'),
    quantity: count('La quantité', { min: 1, max: 100_000 }),
  }).strip()).min(1, 'Aucun médicament dans la dispensation.').max(100),
  consultationId: optionalId('La consultation'),
  emergencyId:    optionalId('Le passage aux urgences'),
  prescriptionRefs: z.array(z.object({
    recordId:  id('La consultation'),
    lineIndex: count('La ligne d\'ordonnance', { min: 0, max: 200 }),
  }).strip()).max(100).optional(),
  notes:          optionalText('Les notes'),
}).strict();

// ── Hospitalisation ───────────────────────────────────────────────────────────

export const createAdmissionSchema = z.object({
  patient:         id('Le patient'),
  doctor:          id('Le médecin référent'),
  department:      id('Le service'),
  motif:           text('Le motif d\'hospitalisation', 300),
  diagnosis:       optionalText('Le diagnostic', 500),
  admissionSource: optionalEnum('La source d\'admission', ['urgences', 'consultation', 'direct'] as const),
  admissionDate:   optionalDate('La date d\'admission'),
  room:            optionalText('La chambre', 60),
  roomRef:         optionalId('La chambre'),
  bedNumber:       optionalText('Le lit', 20),
  vitals,
  notes:           optionalText('Les notes'),
}).strict();

export const updateAdmissionSchema = z.object({
  doctor:     optionalId('Le médecin référent'),
  department: optionalId('Le service'),
  motif:      optionalText('Le motif d\'hospitalisation', 300),
  diagnosis:  optionalText('Le diagnostic', 500),
  status:     optionalEnum('Le statut', ['admitted', 'in-care', 'discharged'] as const),
  room:       optionalText('La chambre', 60),
  roomRef:    optionalId('La chambre'),
  bedNumber:  optionalText('Le lit', 20),
  vitals,
  notes:      optionalText('Les notes'),
}).strict();

export const dischargeSchema = z.object({
  diagnosis:      optionalText('Le diagnostic de sortie', 500),
  dischargeDate:  optionalDate('La date de sortie'),
  dischargeNotes: optionalText('Le compte rendu de sortie'),
}).strict();

// ── Chambres et lits ──────────────────────────────────────────────────────────

const ROOM_TYPES  = ['standard', 'private', 'icu', 'maternity', 'observation'] as const;
const ROOM_STATUS = ['available', 'partial', 'full', 'maintenance', 'reserved'] as const;

export const createRoomSchema = z.object({
  number:     text('Le numéro de chambre', 20),
  department: id('Le service'),
  floor:      optionalText('L\'étage', 40),
  type:       optionalEnum('Le type de chambre', ROOM_TYPES),
  status:     optionalEnum('Le statut', ROOM_STATUS),
  dailyRate:  optionalMoney('Le tarif journalier', { min: 0 }),
  // Les lits sont générés par le contrôleur d'après leur nombre
  totalBeds:  count('Le nombre de lits', { min: 1, max: 20 }).optional(),
  notes:      optionalText('Les notes', 500),
}).strict();

export const updateRoomSchema = createRoomSchema.partial();

export const clinicalListQuery = listQuery.extend({
  patient:    optionalId('Le patient'),
  doctor:     optionalId('Le médecin'),
  department: optionalId('Le service'),
});
