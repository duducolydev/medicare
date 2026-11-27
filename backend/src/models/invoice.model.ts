import mongoose, { Document, Schema } from 'mongoose';

/**
 * `partial` : au moins un encaissement enregistré, solde restant dû.
 * Le passage sent → partial → paid est piloté par le module Paiements.
 */
export type InvoiceStatus   = 'draft' | 'sent' | 'partial' | 'paid' | 'cancelled';
export type PaymentMethod   = 'cash' | 'mobile_money' | 'insurance' | 'card' | 'autre';
export type InvoiceLineType =
  | 'consultation' | 'lab' | 'pharmacy'
  // Actes facturables ajoutés : séjour, bloc opératoire, imagerie, accouchement
  | 'hospitalisation' | 'bloc' | 'imagerie' | 'maternite'
  | 'other';

export interface IInvoiceLine {
  description: string;
  quantity:    number;
  unitPrice:   number;
  totalPrice:  number;
  type:        InvoiceLineType;
  reference?:  string;
}

export interface IInvoice extends Document {
  invoiceNumber:  string;
  patient:        mongoose.Types.ObjectId;
  consultation?:  mongoose.Types.ObjectId;
  labRequests:    mongoose.Types.ObjectId[];
  dispensings:    mongoose.Types.ObjectId[];
  admissions:      mongoose.Types.ObjectId[];
  interventions:   mongoose.Types.ObjectId[];
  imagingRequests: mongoose.Types.ObjectId[];
  deliveries:      mongoose.Types.ObjectId[];
  lines:          IInvoiceLine[];
  subtotal:       number;
  discount:       number;
  totalAmount:    number;
  /** Somme des encaissements actifs rattachés à la facture */
  amountPaid:     number;
  status:             InvoiceStatus;
  paymentMethod?:     PaymentMethod;
  paidAt?:            Date;
  sentAt?:            Date;
  notes?:             string;
  insuranceProvider?: string;
  insuranceCoverage?: number;
  /** Organisme payeur du référentiel Assurances (remplace la saisie libre) */
  insurer?:           mongoose.Types.ObjectId;
  /** Part prise en charge par l'organisme, en valeur */
  insurerAmount?:     number;
  /**
   * Suivi du tiers payant :
   * pending = part assureur à réclamer · claimed = portée sur un bordereau
   * settled = réglée par l'organisme · rejected = refusée, à recouvrer sur le patient
   */
  insuranceStatus?:   'pending' | 'claimed' | 'settled' | 'rejected';
  /** Bordereau sur lequel la part assureur a été portée */
  claim?:             mongoose.Types.ObjectId;
  createdBy:          mongoose.Types.ObjectId;
}

const InvoiceLineSchema = new Schema<IInvoiceLine>({
  description: { type: String, required: true },
  quantity:    { type: Number, required: true, min: 1 },
  unitPrice:   { type: Number, required: true, min: 0 },
  totalPrice:  { type: Number, required: true, min: 0 },
  type:        { type: String, required: true, enum: ['consultation','lab','pharmacy','hospitalisation','bloc','imagerie','maternite','other'] },
  reference:   { type: String },
}, { _id: false });

const InvoiceSchema = new Schema<IInvoice>({
  invoiceNumber:  { type: String, required: true, unique: true },
  patient:        { type: Schema.Types.ObjectId, ref: 'Patient',      required: true },
  consultation:   { type: Schema.Types.ObjectId, ref: 'MedicalRecord' },
  labRequests:    [{ type: Schema.Types.ObjectId, ref: 'LabRequest' }],
  dispensings:    [{ type: Schema.Types.ObjectId, ref: 'Dispensing' }],
  // Pièces d'origine des autres actes facturés
  admissions:      [{ type: Schema.Types.ObjectId, ref: 'Admission' }],
  interventions:   [{ type: Schema.Types.ObjectId, ref: 'BlocIntervention' }],
  imagingRequests: [{ type: Schema.Types.ObjectId, ref: 'ImagingRequest' }],
  deliveries:      [{ type: Schema.Types.ObjectId, ref: 'Delivery' }],
  lines:          [InvoiceLineSchema],
  subtotal:       { type: Number, required: true, min: 0, default: 0 },
  discount:       { type: Number, default: 0, min: 0 },
  totalAmount:    { type: Number, required: true, min: 0, default: 0 },
  amountPaid:     { type: Number, required: true, min: 0, default: 0 },
  status:         { type: String, enum: ['draft','sent','partial','paid','cancelled'], default: 'draft' },
  paymentMethod:      { type: String, enum: ['cash','mobile_money','insurance','card','autre'] },
  paidAt:             { type: Date },
  sentAt:             { type: Date },
  notes:              { type: String },
  insuranceProvider:  { type: String },
  insuranceCoverage:  { type: Number, min: 0, max: 100 },
  insurer:            { type: Schema.Types.ObjectId, ref: 'Insurer' },
  insurerAmount:      { type: Number, min: 0 },
  insuranceStatus:    { type: String, enum: ['pending','claimed','settled','rejected'] },
  claim:              { type: Schema.Types.ObjectId, ref: 'Claim' },
  createdBy:          { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

InvoiceSchema.index({ patient: 1, createdAt: -1 });
InvoiceSchema.index({ status:  1, createdAt: -1 });
// Sélection des parts assureur à porter sur un bordereau
InvoiceSchema.index({ insurer: 1, insuranceStatus: 1, createdAt: -1 });

export const Invoice = mongoose.model<IInvoice>('Invoice', InvoiceSchema);
