import {
  z, id, optionalId, text, optionalText, money, optionalMoney, count, percent,
  dateString, optionalDate, enumOf, optionalEnum, idParam, listQuery,
} from './common';

/**
 * Entrées de la chaîne financière : facturation, caisse, tiers payant.
 *
 * Les règles qui dépendent de la base restent dans les contrôleurs (solde
 * restant dû, facture déjà soldée, caisse ouverte). Ici, seules la forme et
 * les bornes : un montant est un entier positif, un moyen de paiement est
 * dans la liste, un identifiant a la bonne forme.
 */

// ── Facturation ───────────────────────────────────────────────────────────────

const LINE_TYPES = ['consultation', 'lab', 'pharmacy', 'hospitalisation', 'bloc', 'imagerie', 'maternite', 'other'] as const;
const INVOICE_METHODS = ['cash', 'mobile_money', 'insurance', 'card', 'autre'] as const;

const invoiceLine = z.object({
  description: text('La description de la ligne', 300),
  quantity:    count('La quantité', { min: 1, max: 10_000 }).optional(),
  unitPrice:   money('Le prix unitaire', { min: 0 }).optional(),
  totalPrice:  money('Le total de la ligne', { min: 0 }).optional(),
  type:        optionalEnum('Le type d\'acte', LINE_TYPES),
  reference:   optionalText('La référence', 120),
}).strip();

export const createInvoiceSchema = z.object({
  patientId:         id('Le patient'),
  insurerId:         optionalId('L\'organisme payeur'),
  consultationId:    optionalId('La consultation'),
  labRequestIds:     z.array(id('Une analyse')).max(100).optional(),
  dispensingIds:     z.array(id('Une dispensation')).max(100).optional(),
  admissionIds:      z.array(id('Un séjour')).max(100).optional(),
  interventionIds:   z.array(id('Une intervention')).max(100).optional(),
  imagingRequestIds: z.array(id('Un examen d\'imagerie')).max(100).optional(),
  deliveryIds:       z.array(id('Un accouchement')).max(100).optional(),
  extraLines:        z.array(invoiceLine).max(200).optional(),
  discount:          optionalMoney('La remise', { min: 0 }),
  notes:             optionalText('Les notes'),
  insuranceProvider: optionalText('L\'organisme', 120),
  insuranceCoverage: percent('Le taux de prise en charge').optional(),
}).strict();

export const updateInvoiceSchema = z.object({
  lines:             z.array(invoiceLine).max(200).optional(),
  discount:          optionalMoney('La remise', { min: 0 }),
  notes:             optionalText('Les notes'),
  insurerId:         optionalId('L\'organisme payeur'),
  insuranceProvider: optionalText('L\'organisme', 120),
  insuranceCoverage: percent('Le taux de prise en charge').optional(),
  clearInsurance:    z.coerce.boolean().optional(),
}).strict();

export const markAsPaidSchema = z.object({
  paymentMethod: enumOf('Le mode de paiement', INVOICE_METHODS),
  reference:     optionalText('La référence', 120),
  payerName:     optionalText('Le nom du payeur', 120),
}).strict();

// ── Caisse ────────────────────────────────────────────────────────────────────

const PAYMENT_METHODS = ['cash', 'wave', 'orange_money', 'free_money', 'card', 'bank_transfer', 'check', 'insurance', 'other'] as const;

/**
 * Un encaissement porte soit sur une facture, soit sur un patient (avance).
 * Le contrôleur vérifie ensuite que l'un des deux est bien résolu.
 */
export const createPaymentSchema = z.object({
  invoiceId: optionalId('La facture'),
  patientId: optionalId('Le patient'),
  amount:    money('Le montant'),
  method:    enumOf('Le moyen de paiement', PAYMENT_METHODS),
  reference: optionalText('La référence', 120),
  payerName: optionalText('Le nom du payeur', 120),
  notes:     optionalText('La note', 500),
  paidAt:    optionalDate('La date de règlement'),
}).strict().refine(v => v.invoiceId || v.patientId, {
  message: 'Indiquez une facture ou un patient.',
});

export const refundSchema = z.object({
  amount: optionalMoney('Le montant remboursé'),
  reason: text('Le motif du remboursement', 300),
}).strict();

export const openSessionSchema = z.object({
  openingFloat: money('Le fond de caisse', { min: 0 }),
}).strict();

export const cashMovementSchema = z.object({
  type:   enumOf('Le type de mouvement', ['in', 'out'] as const),
  amount: money('Le montant'),
  reason: text('Le motif', 200),
}).strict();

export const closeSessionSchema = z.object({
  countedCash: money('Le montant compté', { min: 0 }),
  notes:       optionalText('Les observations', 500),
}).strict();

export const paymentListQuery = listQuery.extend({
  patient: optionalId('Le patient'),
  invoice: optionalId('La facture'),
  session: optionalId('La session de caisse'),
  method:  optionalEnum('Le moyen de paiement', PAYMENT_METHODS),
  status:  optionalEnum('Le statut', ['completed', 'refunded', 'cancelled'] as const),
});

// ── Assurances et tiers payant ────────────────────────────────────────────────

const INSURER_TYPES   = ['assurance', 'ipm', 'mutuelle', 'ong', 'etat'] as const;
const COVERAGE_SCOPES = ['all', ...LINE_TYPES] as const;
const SETTLEMENT_METHODS = ['bank_transfer', 'check', 'cash', 'wave', 'orange_money', 'other'] as const;

const coverageRule = z.object({
  lineType: enumOf('Le type d\'acte couvert', COVERAGE_SCOPES),
  coverage: percent('Le taux de couverture'),
  // Chaîne vide tolérée : le formulaire envoie un champ vidé
  ceiling:  z.preprocess(v => (v === '' || v === null ? undefined : v), money('Le plafond', { min: 0 }).optional()),
}).strip();

export const createInsurerSchema = z.object({
  name:            text('Le nom de l\'organisme', 120),
  code:            optionalText('Le code', 20),
  type:            optionalEnum('Le type d\'organisme', INSURER_TYPES),
  agreementNumber: optionalText('Le numéro de convention', 60),
  defaultCoverage: percent('Le taux par défaut').optional(),
  rules:           z.array(coverageRule).max(20).optional(),
  contactName:     optionalText('L\'interlocuteur', 120),
  phone:           optionalText('Le téléphone', 30),
  email:           optionalText('L\'adresse e-mail', 120),
  address:         optionalText('L\'adresse', 200),
  paymentTermDays: count('Le délai de règlement', { min: 0, max: 365 }).optional(),
  validFrom:       optionalDate('La date de début de convention'),
  validUntil:      optionalDate('La date de fin de convention'),
  isActive:        z.coerce.boolean().optional(),
  notes:           optionalText('Les notes', 500),
}).strict();

export const updateInsurerSchema = createInsurerSchema.partial();

export const simulateCoverageSchema = z.object({
  insurerId: id('L\'organisme payeur'),
  lines: z.array(z.object({
    description: optionalText('La description', 300),
    type:        optionalEnum('Le type d\'acte', LINE_TYPES),
    totalPrice:  money('Le montant de la ligne', { min: 0 }),
  }).strip()).min(1, 'Indiquez au moins une ligne à simuler.').max(200),
  patientCoverage: percent('Le taux du contrat patient').optional(),
}).strict();

export const createClaimSchema = z.object({
  insurerId:  id('L\'organisme payeur'),
  from:       optionalDate('La date de début'),
  to:         optionalDate('La date de fin'),
  invoiceIds: z.array(id('Une facture')).max(500).optional(),
  notes:      optionalText('Les notes', 500),
}).strict();

export const updateClaimSchema = z.object({
  notes:           optionalText('Les notes', 500),
  removeInvoiceId: optionalId('La facture à retirer'),
}).strict();

export const settlementSchema = z.object({
  amount:    money('Le montant du règlement'),
  date:      optionalDate('La date du règlement'),
  method:    optionalEnum('Le moyen de règlement', SETTLEMENT_METHODS),
  reference: optionalText('La référence', 120),
  notes:     optionalText('Les notes', 500),
}).strict();

export const rejectLineSchema = z.object({
  invoiceId:      id('La facture concernée'),
  reason:         text('Le motif du rejet', 300),
  acceptedAmount: optionalMoney('Le montant accordé', { min: 0 }),
}).strict();

export const closeClaimSchema = z.object({
  reason: optionalText('Le motif', 300),
}).strict();

export const invoiceIdParam = idParam('L\'identifiant de la facture');
export const paymentIdParam = idParam('L\'identifiant du reçu');
export const insurerIdParam = idParam('L\'identifiant de l\'organisme');
export const claimIdParam   = idParam('L\'identifiant du bordereau');
export const sessionIdParam = idParam('L\'identifiant de la session de caisse');

// ══ Comptabilité ═════════════════════════════════════════════════════════════

const TX_TYPES   = ['income', 'expense'] as const;
const TX_METHODS = ['cash', 'bank_transfer', 'check', 'orange_money', 'wave', 'card', 'mobile_money', 'insurance', 'other'] as const;
const TX_STATUS  = ['pending', 'validated', 'cancelled'] as const;

/**
 * Écriture comptable saisie à la main. Les écritures issues de la facturation
 * ou de l'approvisionnement sont produites par le serveur : `sourceModule`,
 * `transactionNumber` et le valideur ne sont donc pas acceptés ici, sans quoi
 * une saisie manuelle pourrait se faire passer pour un règlement de facture et
 * fausser le rapprochement.
 */
export const createTransactionSchema = z.object({
  type:          enumOf('Le type d\'écriture', TX_TYPES),
  category:      text('La catégorie', 120),
  description:   text('Le libellé', 300),
  amount:        money('Le montant', { min: 0 }),
  date:          dateString('La date'),
  paymentMethod: enumOf('Le moyen de paiement', TX_METHODS),
  reference:     optionalText('La pièce de référence', 120),
  status:        optionalEnum('Le statut', TX_STATUS),
  notes:         optionalText('Les notes'),
  patient:       optionalId('Le patient'),
  doctor:        optionalId('Le médecin'),
  department:    optionalId('Le service'),
}).strict();

export const updateTransactionSchema = z.object({
  type:          optionalEnum('Le type d\'écriture', TX_TYPES),
  category:      optionalText('La catégorie', 120),
  description:   optionalText('Le libellé', 300),
  amount:        optionalMoney('Le montant', { min: 0 }),
  date:          optionalDate('La date'),
  paymentMethod: optionalEnum('Le moyen de paiement', TX_METHODS),
  reference:     optionalText('La pièce de référence', 120),
  status:        optionalEnum('Le statut', TX_STATUS),
  notes:         optionalText('Les notes'),
  patient:       optionalId('Le patient'),
  doctor:        optionalId('Le médecin'),
  department:    optionalId('Le service'),
}).strict();

export const transactionIdParam = idParam('L\'identifiant de l\'écriture');
