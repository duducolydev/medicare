import mongoose, { Document, Schema } from 'mongoose';

/**
 * Bordereau de remboursement adressé à un organisme payeur.
 *
 * C'est la pièce qui manquait entre la facture et l'encaissement du tiers
 * payant : les parts assureur restaient dispersées sur les factures, sans
 * moyen de savoir ce qui avait été réclamé, réglé ou rejeté.
 *
 * Un bordereau regroupe les parts assureur d'une période, part en règlement
 * (`submitted`), puis reçoit des règlements partiels ou un règlement total.
 * Une ligne rejetée reste tracée avec son motif : la créance correspondante
 * redevient recouvrable auprès du patient.
 */

export type ClaimStatus     = 'draft' | 'submitted' | 'partial' | 'paid' | 'closed';
export type ClaimLineStatus = 'pending' | 'accepted' | 'rejected';

export interface IClaimLine {
  invoice:        mongoose.Types.ObjectId;
  invoiceNumber:  string;
  patient:        mongoose.Types.ObjectId;
  patientName:    string;
  memberId?:      string;
  careDate:       Date;
  /** Part réclamée à l'organisme pour cette facture */
  amount:         number;
  status:         ClaimLineStatus;
  /** Montant effectivement accordé (= amount sauf réduction) */
  acceptedAmount?: number;
  rejectionReason?: string;
}

export interface IClaimSettlement {
  date:      Date;
  amount:    number;
  method:    'bank_transfer' | 'check' | 'cash' | 'wave' | 'orange_money' | 'other';
  reference?: string;
  notes?:    string;
  recordedBy: mongoose.Types.ObjectId;
}

export interface IClaim extends Document {
  claimNumber:   string;
  insurer:       mongoose.Types.ObjectId;
  periodFrom:    Date;
  periodTo:      Date;
  lines:         IClaimLine[];
  /** Total des lignes non rejetées */
  totalClaimed:  number;
  totalSettled:  number;
  totalRejected: number;
  status:        ClaimStatus;
  submittedAt?:  Date;
  /** Échéance conventionnelle = soumission + délai de règlement de l'organisme */
  dueDate?:      Date;
  settlements:   IClaimSettlement[];
  notes?:        string;
  createdBy:     mongoose.Types.ObjectId;
  createdAt:     Date;
}

const LineSchema = new Schema<IClaimLine>({
  invoice:         { type: Schema.Types.ObjectId, ref: 'Invoice', required: true },
  invoiceNumber:   { type: String, required: true },
  patient:         { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
  patientName:     { type: String, required: true },
  memberId:        { type: String, trim: true },
  careDate:        { type: Date, required: true },
  amount:          { type: Number, required: true, min: 0 },
  status:          { type: String, enum: ['pending','accepted','rejected'], default: 'pending' },
  acceptedAmount:  { type: Number, min: 0 },
  rejectionReason: { type: String, trim: true },
}, { _id: false });

const SettlementSchema = new Schema<IClaimSettlement>({
  date:       { type: Date, required: true },
  amount:     { type: Number, required: true, min: 1 },
  method:     { type: String, required: true, enum: ['bank_transfer','check','cash','wave','orange_money','other'], default: 'bank_transfer' },
  reference:  { type: String, trim: true },
  notes:      { type: String, trim: true },
  recordedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { _id: false });

const ClaimSchema = new Schema<IClaim>({
  claimNumber:   { type: String, required: true, unique: true },
  insurer:       { type: Schema.Types.ObjectId, ref: 'Insurer', required: true },
  periodFrom:    { type: Date, required: true },
  periodTo:      { type: Date, required: true },
  lines:         { type: [LineSchema], default: [] },
  totalClaimed:  { type: Number, required: true, min: 0, default: 0 },
  totalSettled:  { type: Number, required: true, min: 0, default: 0 },
  totalRejected: { type: Number, required: true, min: 0, default: 0 },
  status:        { type: String, enum: ['draft','submitted','partial','paid','closed'], default: 'draft' },
  submittedAt:   { type: Date },
  dueDate:       { type: Date },
  settlements:   { type: [SettlementSchema], default: [] },
  notes:         { type: String, trim: true },
  createdBy:     { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

ClaimSchema.index({ insurer: 1, createdAt: -1 });
ClaimSchema.index({ status: 1, dueDate: 1 });

export const Claim = mongoose.model<IClaim>('Claim', ClaimSchema);
