import mongoose, { Document, Schema } from 'mongoose';

/**
 * Encaissement (reçu de caisse).
 *
 * Une facture peut être réglée en plusieurs fois et par plusieurs moyens :
 * le paiement devient donc la pièce élémentaire, et `Invoice.amountPaid` n'est
 * que la somme des paiements actifs. Le reçu est numéroté et ne se supprime
 * pas — un encaissement erroné se rembourse (`status = refunded`), ce qui
 * conserve la piste d'audit exigée en caisse.
 */

export type PaymentMethod =
  | 'cash' | 'wave' | 'orange_money' | 'free_money'
  | 'card' | 'bank_transfer' | 'check' | 'insurance' | 'other';

export type PaymentStatus = 'completed' | 'refunded' | 'cancelled';

/** Moyens qui alimentent physiquement le tiroir-caisse. */
export const CASH_METHODS: PaymentMethod[] = ['cash'];

export interface IPayment extends Document {
  receiptNumber: string;
  invoice?:      mongoose.Types.ObjectId;
  patient:       mongoose.Types.ObjectId;
  amount:        number;
  method:        PaymentMethod;
  /** Référence externe : n° de transaction Wave/OM, n° de chèque, autorisation carte… */
  reference?:    string;
  /** Payeur lorsqu'il diffère du patient (parent, employeur, assurance…) */
  payerName?:    string;
  /** Session de caisse d'imputation (uniquement pour les règlements en espèces) */
  session?:      mongoose.Types.ObjectId;
  /** Dossier d'admission dont ce reçu constitue l'acompte */
  admissionRequest?: mongoose.Types.ObjectId;
  status:        PaymentStatus;
  paidAt:        Date;
  notes?:        string;
  refundedAmount?: number;
  refundedAt?:     Date;
  refundReason?:   string;
  refundedBy?:     mongoose.Types.ObjectId;
  receivedBy:      mongoose.Types.ObjectId;
  createdAt:       Date;
}

const PaymentSchema = new Schema<IPayment>({
  receiptNumber: { type: String, required: true, unique: true },
  invoice:       { type: Schema.Types.ObjectId, ref: 'Invoice' },
  patient:       { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
  amount:        { type: Number, required: true, min: 1 },
  method:        { type: String, required: true, enum: ['cash','wave','orange_money','free_money','card','bank_transfer','check','insurance','other'] },
  reference:     { type: String, trim: true },
  payerName:     { type: String, trim: true },
  session:       { type: Schema.Types.ObjectId, ref: 'CashSession' },
  admissionRequest: { type: Schema.Types.ObjectId, ref: 'AdmissionRequest' },
  status:        { type: String, enum: ['completed','refunded','cancelled'], default: 'completed' },
  paidAt:        { type: Date, required: true, default: Date.now },
  notes:         { type: String, trim: true },
  refundedAmount:{ type: Number, min: 0 },
  refundedAt:    { type: Date },
  refundReason:  { type: String, trim: true },
  refundedBy:    { type: Schema.Types.ObjectId, ref: 'User' },
  receivedBy:    { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

PaymentSchema.index({ paidAt: -1 });
PaymentSchema.index({ patient: 1, paidAt: -1 });
PaymentSchema.index({ invoice: 1 });
PaymentSchema.index({ session: 1 });
PaymentSchema.index({ admissionRequest: 1 });
PaymentSchema.index({ method: 1, status: 1, paidAt: -1 });

export const Payment = mongoose.model<IPayment>('Payment', PaymentSchema);
