import { AccountingTransaction, PaymentMethod } from '../models/accountingTransaction.model';
import { Settings } from '../models/settings.model';
import { nextSequence, maxExistingSeq } from '../models/counter.model';

/**
 * Écritures comptables générées automatiquement par les autres modules.
 *
 * Avant : une facture payée ou un bon de commande réceptionné ne laissait aucune
 * trace en Comptabilité, et le chiffre d'affaires y différait de celui de
 * l'Analytique (calculé, lui, sur les factures).
 *
 * Les écritures sont créées au statut « validé » : elles constatent un
 * encaissement ou un décaissement déjà intervenu, pas une prévision.
 * `reference` porte le numéro de la pièce d'origine, ce qui rend l'opération
 * idempotente (pas de doublon si l'action est rejouée) et permet le
 * rapprochement depuis l'écran Comptabilité.
 */

type SourceModule = 'facturation' | 'approvisionnement';

/** Moyens de paiement Facturation → Comptabilité. */
const PAYMENT_MAP: Record<string, PaymentMethod> = {
  cash:         'cash',
  mobile_money: 'mobile_money',
  insurance:    'insurance',
  card:         'card',
  autre:        'other',
};

/** Type de ligne de facture → catégorie de recette. */
const CATEGORY_BY_LINE: Record<string, string> = {
  consultation:    'Consultations',
  lab:             'Laboratoire',
  pharmacy:        'Pharmacie',
  hospitalisation: 'Hospitalisation',
  bloc:            'Bloc opératoire',
  imagerie:        'Imagerie',
  maternite:       'Maternité',
  other:           'Autres recettes',
};

/** La Comptabilité est-elle activée ? Sinon aucune écriture n'est générée. */
async function accountingEnabled(): Promise<boolean> {
  const settings = await Settings.findOne().select('modules').lean();
  return (settings as any)?.modules?.comptabilite !== false;
}

async function nextNumber(): Promise<string> {
  const year   = new Date().getFullYear();
  const prefix = `TRX-${year}-`;
  return nextSequence('accounting:' + year, prefix, 4,
    () => maxExistingSeq(AccountingTransaction, 'transactionNumber', prefix));
}

/**
 * Catégorie de recette d'une facture : l'activité qui pèse le plus dans le total.
 * Une facture mixte est imputée à sa composante principale ; le détail reste
 * consultable sur la facture elle-même.
 */
function dominantCategory(lines: { type?: string; totalPrice?: number }[]): string {
  const byType = new Map<string, number>();
  for (const l of lines ?? []) {
    const t = l.type ?? 'other';
    byType.set(t, (byType.get(t) ?? 0) + (l.totalPrice ?? 0));
  }
  let best = 'other', bestAmount = -1;
  for (const [t, amount] of byType) if (amount > bestAmount) { best = t; bestAmount = amount; }
  return CATEGORY_BY_LINE[best] ?? 'Autres recettes';
}

/** Écriture déjà passée pour cette pièce ? */
async function alreadyRecorded(sourceModule: SourceModule, reference: string): Promise<boolean> {
  return !!(await AccountingTransaction.exists({
    sourceModule, reference, status: { $ne: 'cancelled' },
  }));
}

/**
 * Facture payée → recette.
 * Le montant retenu est `totalAmount`, c'est-à-dire la part réellement encaissée
 * après remise ou prise en charge assurance.
 */
export async function recordInvoicePayment(invoice: any, userId: string): Promise<void> {
  try {
    if (!(await accountingEnabled())) return;
    if (await alreadyRecorded('facturation', invoice.invoiceNumber)) return;

    const patientId = invoice.patient?._id ?? invoice.patient;
    const patUser   = invoice.patient?.user;
    const patName   = patUser ? `${patUser.firstName ?? ''} ${patUser.lastName ?? ''}`.trim() : '';

    await AccountingTransaction.create({
      transactionNumber: await nextNumber(),
      type:         'income',
      category:     dominantCategory(invoice.lines),
      description:  `Facture ${invoice.invoiceNumber}${patName ? ` — ${patName}` : ''}`,
      amount:       invoice.totalAmount,
      date:         invoice.paidAt ?? new Date(),
      paymentMethod: PAYMENT_MAP[invoice.paymentMethod as string] ?? 'other',
      reference:    invoice.invoiceNumber,
      sourceModule: 'facturation',
      status:       'validated',
      validatedBy:  userId,
      validatedAt:  new Date(),
      patient:      patientId,
      createdBy:    userId,
    });
  } catch (err) {
    // Ne jamais faire échouer l'encaissement à cause de l'écriture comptable
    console.error('[Comptabilité] Écriture de recette non créée :', err);
  }
}

/**
 * Facture annulée après paiement → la recette correspondante est annulée.
 * L'écriture est conservée au statut « annulé » plutôt que supprimée,
 * afin de garder la trace comptable.
 */
export async function reverseInvoicePayment(invoiceNumber: string, userId: string): Promise<void> {
  try {
    await AccountingTransaction.updateMany(
      { sourceModule: 'facturation', reference: invoiceNumber, status: { $ne: 'cancelled' } },
      { status: 'cancelled', notes: `Annulée avec la facture ${invoiceNumber}`, validatedBy: userId, validatedAt: new Date() },
    );
  } catch (err) {
    console.error('[Comptabilité] Annulation de recette échouée :', err);
  }
}

/**
 * Bon de commande réceptionné → dépense.
 * `amount` correspond à la valeur de la marchandise effectivement reçue, qui
 * peut être inférieure au total commandé en cas de réception partielle.
 */
export async function recordPurchaseExpense(
  order: any,
  amount: number,
  userId: string,
  partial: boolean,
): Promise<void> {
  try {
    if (amount <= 0) return;
    if (!(await accountingEnabled())) return;

    // Une réception partielle peut se répéter : la référence porte le rang
    const count     = await AccountingTransaction.countDocuments({ sourceModule: 'approvisionnement', reference: { $regex: `^${order.orderNumber}` } });
    const reference = partial ? `${order.orderNumber}/${count + 1}` : order.orderNumber;
    if (!partial && await alreadyRecorded('approvisionnement', reference)) return;

    const supplier = order.supplier?.name ?? '';

    await AccountingTransaction.create({
      transactionNumber: await nextNumber(),
      type:         'expense',
      category:     'Médicaments & consommables',
      description:  `Réception ${order.orderNumber}${supplier ? ` — ${supplier}` : ''}${partial ? ' (partielle)' : ''}`,
      amount,
      date:         new Date(),
      paymentMethod: 'bank_transfer',
      reference,
      sourceModule: 'approvisionnement',
      status:       'validated',
      validatedBy:  userId,
      validatedAt:  new Date(),
      createdBy:    userId,
    });
  } catch (err) {
    console.error('[Comptabilité] Écriture de dépense non créée :', err);
  }
}

/** Moyens de paiement Caisse → Comptabilité. */
const RECEIPT_PAYMENT_MAP: Record<string, PaymentMethod> = {
  cash:          'cash',
  wave:          'wave',
  orange_money:  'orange_money',
  free_money:    'mobile_money',
  card:          'card',
  bank_transfer: 'bank_transfer',
  check:         'check',
  insurance:     'insurance',
  other:         'other',
};

/**
 * Encaissement de caisse → recette.
 *
 * L'écriture porte le numéro de reçu : un règlement en plusieurs fois donne
 * donc autant d'écritures que d'encaissements, toutes rapprochables de la
 * facture via sa catégorie et le libellé.
 */
export async function recordPaymentReceipt(payment: any, invoice: any | null, userId: string): Promise<void> {
  try {
    if (!(await accountingEnabled())) return;
    if (await alreadyRecorded('facturation', payment.receiptNumber)) return;

    const patientId = payment.patient?._id ?? payment.patient;
    const patUser   = payment.patient?.user;
    const patName   = patUser ? `${patUser.firstName ?? ''} ${patUser.lastName ?? ''}`.trim() : '';
    const invNumber = invoice?.invoiceNumber;

    await AccountingTransaction.create({
      transactionNumber: await nextNumber(),
      type:         'income',
      category:     invoice ? dominantCategory(invoice.lines) : 'Autres recettes',
      description:  `Encaissement ${payment.receiptNumber}${invNumber ? ` — facture ${invNumber}` : ' — avance patient'}${patName ? ` — ${patName}` : ''}`,
      amount:       payment.amount,
      date:         payment.paidAt ?? new Date(),
      paymentMethod: RECEIPT_PAYMENT_MAP[payment.method as string] ?? 'other',
      reference:    payment.receiptNumber,
      sourceModule: 'facturation',
      status:       'validated',
      validatedBy:  userId,
      validatedAt:  new Date(),
      patient:      patientId,
      createdBy:    userId,
    });
  } catch (err) {
    // Ne jamais faire échouer l'encaissement à cause de l'écriture comptable
    console.error('[Comptabilité] Écriture d\'encaissement non créée :', err);
  }
}

/**
 * Remboursement d'un encaissement.
 * Remboursement total → l'écriture de recette est annulée.
 * Remboursement partiel → une écriture de dépense constate la sortie de caisse,
 * la recette d'origine restant inchangée pour conserver la trace du règlement.
 */
export async function reversePaymentReceipt(
  payment: any,
  amount: number,
  userId: string,
  partial: boolean,
): Promise<void> {
  try {
    if (!partial) {
      // La recette est annulée, donc les dépenses de remboursement partiel qui
      // la corrigeaient n'ont plus d'objet : les laisser actives ferait
      // apparaître une sortie d'argent sans recette en face.
      await AccountingTransaction.updateMany(
        {
          sourceModule: 'facturation',
          reference: { $in: [payment.receiptNumber, `${payment.receiptNumber}/R`] },
          status: { $ne: 'cancelled' },
        },
        { status: 'cancelled', notes: `Remboursée — reçu ${payment.receiptNumber}`, validatedBy: userId, validatedAt: new Date() },
      );
      return;
    }
    if (amount <= 0) return;
    if (!(await accountingEnabled())) return;

    await AccountingTransaction.create({
      transactionNumber: await nextNumber(),
      type:         'expense',
      category:     'Remboursements patients',
      description:  `Remboursement partiel — reçu ${payment.receiptNumber}`,
      amount,
      date:         new Date(),
      paymentMethod: RECEIPT_PAYMENT_MAP[payment.method as string] ?? 'other',
      reference:    `${payment.receiptNumber}/R`,
      sourceModule: 'facturation',
      status:       'validated',
      validatedBy:  userId,
      validatedAt:  new Date(),
      patient:      payment.patient?._id ?? payment.patient,
      createdBy:    userId,
    });
  } catch (err) {
    console.error('[Comptabilité] Remboursement non enregistré :', err);
  }
}

/**
 * Sortie d'espèces de la caisse (dépense réglée en liquide depuis le tiroir).
 * Les entrées d'appoint ne sont pas comptabilisées : ce n'est pas une recette,
 * seulement un mouvement de trésorerie interne.
 */
export async function recordCashOut(
  session: any,
  amount: number,
  reason: string,
  userId: string,
): Promise<void> {
  try {
    if (amount <= 0) return;
    if (!(await accountingEnabled())) return;

    await AccountingTransaction.create({
      transactionNumber: await nextNumber(),
      type:         'expense',
      category:     'Autres dépenses',
      description:  `Sortie de caisse ${session.sessionNumber} — ${reason}`,
      amount,
      date:         new Date(),
      paymentMethod: 'cash',
      reference:    `${session.sessionNumber}/S${(session.movements?.length ?? 0) + 1}`,
      sourceModule: 'facturation',
      status:       'validated',
      validatedBy:  userId,
      validatedAt:  new Date(),
      createdBy:    userId,
    });
  } catch (err) {
    console.error('[Comptabilité] Sortie de caisse non enregistrée :', err);
  }
}

/**
 * Règlement reçu d'un organisme payeur (tiers payant) → recette.
 *
 * Les parts assureur n'étaient jusqu'ici jamais constatées en Comptabilité :
 * seule la part patient passait par la Facturation. La recette est rattachée
 * au bordereau, ce qui permet de rapprocher le virement reçu des factures
 * qu'il couvre.
 */
export async function recordClaimSettlement(
  claim: any,
  settlement: { amount: number; date: Date; method?: string; reference?: string },
  rank: number,
  userId: string,
): Promise<void> {
  try {
    if (settlement.amount <= 0) return;
    if (!(await accountingEnabled())) return;

    const reference = `${claim.claimNumber}/R${rank}`;
    if (await alreadyRecorded('facturation', reference)) return;

    const insurerName = claim.insurer?.name ?? '';
    const METHODS: Record<string, PaymentMethod> = {
      bank_transfer: 'bank_transfer', check: 'check', cash: 'cash',
      wave: 'wave', orange_money: 'orange_money', other: 'other',
    };

    await AccountingTransaction.create({
      transactionNumber: await nextNumber(),
      type:         'income',
      category:     'Tiers payant',
      description:  `Règlement ${claim.claimNumber}${insurerName ? ` — ${insurerName}` : ''}${settlement.reference ? ` (${settlement.reference})` : ''}`,
      amount:       settlement.amount,
      date:         settlement.date ?? new Date(),
      paymentMethod: METHODS[settlement.method ?? 'bank_transfer'] ?? 'bank_transfer',
      reference,
      sourceModule: 'facturation',
      status:       'validated',
      validatedBy:  userId,
      validatedAt:  new Date(),
      createdBy:    userId,
    });
  } catch (err) {
    console.error('[Comptabilite] Reglement tiers payant non enregistre :', err);
  }
}
