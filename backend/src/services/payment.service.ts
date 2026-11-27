import mongoose from 'mongoose';
import { Payment, IPayment, PaymentMethod } from '../models/payment.model';
import { CashSession } from '../models/cash-session.model';
import { Invoice }      from '../models/invoice.model';
import type { PaymentMethod as InvoicePaymentMethod } from '../models/invoice.model';
import { nextSequence, maxExistingSeq } from '../models/counter.model';
import { AppError } from '../middlewares/error.middleware';
import { recordPaymentReceipt, reversePaymentReceipt } from './accounting.service';

/**
 * Règlements : création des reçus, imputation sur la facture et remboursements.
 *
 * Le solde d'une facture n'est jamais saisi à la main : il se déduit des
 * paiements actifs (`status = completed`), ce qui garantit que la Facturation,
 * la Caisse et la Comptabilité affichent le même montant même si un reçu est
 * remboursé après coup.
 */

/** Moyen de caisse → moyen enregistré sur la facture (enum historique). */
const INVOICE_METHOD: Record<PaymentMethod, InvoicePaymentMethod> = {
  cash:          'cash',
  wave:          'mobile_money',
  orange_money:  'mobile_money',
  free_money:    'mobile_money',
  card:          'card',
  bank_transfer: 'autre',
  check:         'autre',
  insurance:     'insurance',
  other:         'autre',
};

export const PAYMENT_POPULATE = [
  { path: 'patient',    select: 'patientId user', populate: { path: 'user', select: 'firstName lastName email phone' } },
  { path: 'invoice',    select: 'invoiceNumber totalAmount amountPaid status' },
  { path: 'receivedBy', select: 'firstName lastName role' },
  { path: 'session',    select: 'sessionNumber status' },
];

const oid = (id: unknown) => new mongoose.Types.ObjectId(String(id));

export async function nextReceiptNumber(): Promise<string> {
  const year   = new Date().getFullYear();
  const prefix = `REC-${year}-`;
  return nextSequence('payment:' + year, prefix, 4,
    () => maxExistingSeq(Payment, 'receiptNumber', prefix));
}

export async function nextSessionNumber(): Promise<string> {
  const year   = new Date().getFullYear();
  const prefix = `CAI-${year}-`;
  return nextSequence('cash-session:' + year, prefix, 4,
    () => maxExistingSeq(CashSession, 'sessionNumber', prefix));
}

/** Part nette d'un reçu : montant encaissé moins ce qui a été remboursé. */
const NET_AMOUNT = { $subtract: ['$amount', { $ifNull: ['$refundedAmount', 0] }] };

/** Montant déjà encaissé sur une facture (reçus actifs, net des remboursements). */
export async function paidAmountFor(invoiceId: string): Promise<number> {
  const agg = await Payment.aggregate([
    { $match: { invoice: oid(invoiceId), status: 'completed' } },
    { $group: { _id: null, total: { $sum: NET_AMOUNT } } },
  ]);
  return agg[0]?.total ?? 0;
}

/**
 * Recalcule `amountPaid` et le statut d'une facture à partir de ses paiements.
 * Appelé après chaque encaissement ou remboursement.
 */
export async function syncInvoiceSettlement(invoiceId: string): Promise<void> {
  const invoice = await Invoice.findById(invoiceId);
  if (!invoice || invoice.status === 'cancelled') return;

  const paid = await paidAmountFor(invoiceId);
  invoice.amountPaid = paid;

  if (paid >= invoice.totalAmount && invoice.totalAmount > 0) {
    const last = await Payment.findOne({ invoice: invoiceId, status: 'completed' }).sort({ paidAt: -1 });
    invoice.status        = 'paid';
    invoice.paidAt        = last?.paidAt ?? new Date();
    invoice.paymentMethod = last ? INVOICE_METHOD[last.method] : invoice.paymentMethod;
  } else if (paid > 0) {
    invoice.status = 'partial';
    invoice.paidAt = undefined;
  } else {
    // Plus aucun encaissement : la facture retourne à son état d'avant règlement
    invoice.status        = invoice.sentAt ? 'sent' : 'draft';
    invoice.paidAt        = undefined;
    invoice.paymentMethod = undefined;
  }
  await invoice.save();
}

/** Session de caisse ouverte d'un utilisateur, le cas échéant. */
export async function openSessionOf(userId: string) {
  return CashSession.findOne({ cashier: userId, status: 'open' });
}

export interface RegisterPaymentInput {
  invoiceId?: string;
  patientId?: string;
  /** Acompte rattaché à un dossier d'admission (bureau des entrées) */
  admissionRequestId?: string;
  amount:     number;
  method:     PaymentMethod;
  reference?: string;
  payerName?: string;
  notes?:     string;
  paidAt?:    string | Date;
}

/**
 * Enregistre un encaissement et met la facture à jour.
 *
 * Un règlement en espèces exige une session de caisse ouverte : sans elle, le
 * montant ne serait rattaché à aucun fond de caisse et la clôture ne pourrait
 * pas être contrôlée.
 */
export async function registerPayment(input: RegisterPaymentInput, userId: string): Promise<IPayment> {
  const amount = Math.round(Number(input.amount));
  if (!Number.isFinite(amount) || amount <= 0) throw new AppError('Le montant doit être supérieur à zéro.', 400);
  if (!input.method) throw new AppError('Le moyen de paiement est requis.', 400);

  let invoice: any = null;
  let patientId    = input.patientId;

  if (input.invoiceId) {
    invoice = await Invoice.findById(input.invoiceId);
    if (!invoice) throw new AppError('Facture introuvable.', 404);
    if (invoice.status === 'cancelled') throw new AppError('Une facture annulée ne peut pas être encaissée.', 400);
    if (invoice.status === 'draft')     throw new AppError('Cette facture est encore un brouillon : envoyez-la avant de l\'encaisser.', 400);

    const paid    = await paidAmountFor(String(invoice._id));
    const balance = invoice.totalAmount - paid;
    if (balance <= 0)     throw new AppError('Cette facture est déjà soldée.', 400);
    if (amount > balance) throw new AppError(`Le montant dépasse le solde restant dû (${balance}).`, 400);

    patientId = String(invoice.patient);
  }

  if (!patientId) throw new AppError('Le patient est requis.', 400);

  // Les espèces transitent par la caisse ouverte du guichetier
  let sessionId: string | undefined;
  if (input.method === 'cash') {
    const session = await openSessionOf(userId);
    if (!session) throw new AppError('Aucune caisse ouverte : ouvrez votre caisse avant d\'encaisser des espèces.', 400);
    sessionId = String(session._id);
  }

  const payment = await Payment.create({
    receiptNumber: await nextReceiptNumber(),
    invoice:   invoice?._id,
    patient:   patientId,
    amount,
    method:    input.method,
    reference: input.reference?.trim() || undefined,
    payerName: input.payerName?.trim() || undefined,
    session:   sessionId,
    admissionRequest: input.admissionRequestId,
    status:    'completed',
    paidAt:    input.paidAt ? new Date(input.paidAt) : new Date(),
    notes:     input.notes?.trim() || undefined,
    receivedBy: userId,
  });

  if (invoice) await syncInvoiceSettlement(String(invoice._id));

  const populated = await Payment.findById(payment._id).populate(PAYMENT_POPULATE as any);
  await recordPaymentReceipt(populated, invoice, userId);

  return populated as IPayment;
}

/**
 * Rembourse tout ou partie d'un encaissement.
 *
 * Le reçu n'est jamais supprimé : un remboursement total le passe à
 * « remboursé », un remboursement partiel diminue le montant imputé à la
 * facture tout en gardant la trace de la somme rendue.
 */
export async function refundPayment(
  paymentId: string,
  amount: number | undefined,
  reason: string,
  userId: string,
): Promise<IPayment> {
  const payment = await Payment.findById(paymentId);
  if (!payment) throw new AppError('Reçu introuvable.', 404);
  if (payment.status !== 'completed') throw new AppError('Ce reçu a déjà été remboursé ou annulé.', 400);
  if (!reason?.trim()) throw new AppError('Le motif du remboursement est requis.', 400);

  const already  = payment.refundedAmount ?? 0;
  const maxValue = payment.amount - already;
  const value    = amount === undefined ? maxValue : Math.round(Number(amount));
  if (!Number.isFinite(value) || value <= 0) throw new AppError('Le montant remboursé doit être supérieur à zéro.', 400);
  if (value > maxValue) throw new AppError(`Le montant dépasse la part encore encaissée (${maxValue}).`, 400);

  const total = already + value >= payment.amount;

  // `amount` reste le montant d'origine du reçu ; seule `refundedAmount` bouge,
  // et tous les totaux raisonnent sur la différence des deux.
  payment.refundedAmount = already + value;
  payment.refundedAt     = new Date();
  payment.refundReason   = reason.trim();
  payment.refundedBy     = oid(userId) as any;
  if (total) payment.status = 'refunded';
  await payment.save();

  if (payment.invoice) await syncInvoiceSettlement(String(payment.invoice));

  await reversePaymentReceipt(payment, value, userId, !total);

  return (await Payment.findById(payment._id).populate(PAYMENT_POPULATE as any)) as IPayment;
}

/**
 * Espèces encaissées sur une session, nettes des remboursements.
 * Un reçu intégralement remboursé n'y figure plus : l'argent est ressorti
 * du tiroir aussitôt rentré.
 */
export async function cashCollectedIn(sessionId: string): Promise<number> {
  const agg = await Payment.aggregate([
    { $match: { session: oid(sessionId), method: 'cash', status: 'completed' } },
    { $group: { _id: null, total: { $sum: NET_AMOUNT } } },
  ]);
  return agg[0]?.total ?? 0;
}

/** Espèces remboursées sur une session (information de clôture). */
export async function cashRefundedIn(sessionId: string): Promise<number> {
  const agg = await Payment.aggregate([
    { $match: { session: oid(sessionId), method: 'cash' } },
    { $group: { _id: null, total: { $sum: { $ifNull: ['$refundedAmount', 0] } } } },
  ]);
  return agg[0]?.total ?? 0;
}

/** Appoints − sorties d'espèces saisis sur la session. */
export function movementsBalance(session: any): number {
  return (session.movements ?? []).reduce(
    (sum: number, m: any) => sum + (m.type === 'in' ? m.amount : -m.amount), 0,
  );
}

/**
 * Montant théorique du tiroir : fond de caisse + encaissements espèces nets
 * + appoints − sorties.
 */
export async function expectedCashFor(session: any): Promise<number> {
  const collected = await cashCollectedIn(String(session._id));
  return session.openingFloat + collected + movementsBalance(session);
}
