import {
  z, id, optionalId, text, optionalText, money, optionalMoney, count,
  optionalDate, enumOf, optionalEnum, percent, idParam, listQuery, rangeRefine,
} from './common';

/**
 * Entrées du bureau des entrées et des rapports.
 *
 * Les formalités sont un objet partiel : cocher « identité vérifiée » ne doit
 * pas obliger à renvoyer tout le dossier. `depositSettled` est volontairement
 * absent du schéma — il découle des reçus, pas d'une déclaration.
 */

const REQUEST_TYPES = ['programmee', 'urgence', 'transfert', 'consultation'] as const;
const ORIGINS       = ['domicile', 'urgences', 'consultation', 'autre-structure', 'transfert-interne'] as const;
const PAYMENT_METHODS = ['cash', 'wave', 'orange_money', 'free_money', 'card', 'bank_transfer', 'check', 'insurance', 'other'] as const;

const accompanyingPerson = z.object({
  name:         optionalText('Le nom de l\'accompagnant', 120),
  phone:        optionalText('Le téléphone de l\'accompagnant', 30),
  relationship: optionalText('Le lien de parenté', 60),
}).strip().optional();

export const createRequestSchema = z.object({
  patient:         id('Le patient'),
  department:      id('Le service'),
  doctor:          id('Le médecin référent'),
  motif:           text('Le motif d\'admission', 300),
  diagnosis:       optionalText('Le diagnostic', 300),
  type:            optionalEnum('Le type d\'admission', REQUEST_TYPES),
  origin:          optionalEnum('La provenance', ORIGINS),
  originDetail:    optionalText('Le détail de provenance', 200),
  plannedDate:     optionalDate('La date d\'entrée prévue'),
  expectedDays:    count('La durée estimée', { min: 0, max: 365 }).optional(),
  depositRequired: optionalMoney('L\'acompte demandé', { min: 0 }),
  roomRef:         optionalId('La chambre'),
  bedNumber:       optionalText('Le lit', 20),
  accompanyingPerson,
  notes:           optionalText('Les notes', 500),
}).strict();

export const updateRequestSchema = z.object({
  motif:           optionalText('Le motif d\'admission', 300),
  diagnosis:       optionalText('Le diagnostic', 300),
  type:            optionalEnum('Le type d\'admission', REQUEST_TYPES),
  origin:          optionalEnum('La provenance', ORIGINS),
  originDetail:    optionalText('Le détail de provenance', 200),
  plannedDate:     optionalDate('La date d\'entrée prévue'),
  expectedDays:    count('La durée estimée', { min: 0, max: 365 }).optional(),
  department:      optionalId('Le service'),
  doctor:          optionalId('Le médecin référent'),
  roomRef:         optionalId('La chambre'),
  bedNumber:       optionalText('Le lit', 20),
  depositRequired: optionalMoney('L\'acompte demandé', { min: 0 }),
  coverageRate:    percent('Le taux de prise en charge').optional(),
  insuranceNote:   optionalText('La note de couverture', 300),
  accompanyingPerson,
  notes:           optionalText('Les notes', 500),
  formalities: z.object({
    identityVerified:  z.coerce.boolean().optional(),
    consentSigned:     z.coerce.boolean().optional(),
    insuranceVerified: z.coerce.boolean().optional(),
  }).strip().optional(),
}).strict();

export const refuseRequestSchema = z.object({
  reason: text('Le motif du refus', 300),
}).strict();

export const cancelRequestSchema = z.object({
  reason: optionalText('Le motif', 300),
}).strict();

export const depositSchema = z.object({
  amount:    money('Le montant'),
  method:    enumOf('Le moyen de paiement', PAYMENT_METHODS),
  reference: optionalText('La référence', 120),
  notes:     optionalText('La note', 300),
}).strict();

export const admitSchema = z.object({
  roomRef:      optionalId('La chambre'),
  bedNumber:    optionalText('Le lit', 20),
  waiveDeposit: z.coerce.boolean().optional(),
}).strict();

export const requestListQuery = listQuery.extend({
  status:     optionalEnum('Le statut', ['pending', 'approved', 'admitted', 'refused', 'cancelled'] as const),
  type:       optionalEnum('Le type d\'admission', REQUEST_TYPES),
  department: optionalId('Le service'),
  patient:    optionalId('Le patient'),
});

export const requestIdParam = idParam('L\'identifiant du dossier');

// ── Rapports ──────────────────────────────────────────────────────────────────

const REPORT_TYPES = [
  'activite', 'recettes', 'tiers-payant', 'hospitalisation',
  'consultations', 'pharmacie', 'laboratoire', 'patients',
] as const;

const reportBody = z.object({
  type:       enumOf('Le type de rapport', REPORT_TYPES),
  from:       optionalDate('La date de début'),
  to:         optionalDate('La date de fin'),
  department: optionalId('Le service'),
  doctor:     optionalId('Le médecin'),
  title:      optionalText('Le titre', 200),
  notes:      optionalText('Les notes', 500),
}).strict();

// La période est vérifiée ici : les agrégations renvoyaient sinon un rapport
// vide sans dire pourquoi.
export const previewReportSchema = rangeRefine(reportBody);
export const createReportSchema  = rangeRefine(reportBody);

export const reportListQuery = listQuery.extend({
  type:      optionalEnum('Le type de rapport', REPORT_TYPES),
  scheduled: optionalEnum('Le filtre automatique', ['true', 'false'] as const),
});

export const reportIdParam = idParam('L\'identifiant du rapport');
