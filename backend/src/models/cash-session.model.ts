import mongoose, { Document, Schema } from 'mongoose';

/**
 * Session de caisse (journée d'un caissier).
 *
 * Ouverture avec un fond de caisse, encaissements en espèces rattachés à la
 * session, mouvements d'espèces hors facture (appoint, sortie pour dépense),
 * puis clôture : on compare le montant compté dans le tiroir au montant
 * théorique et on garde l'écart. Un caissier n'a qu'une session ouverte à la
 * fois ; tant qu'elle est ouverte, aucun encaissement espèces ne peut lui
 * échapper.
 */

export type CashMovementType = 'in' | 'out';
export type CashSessionStatus = 'open' | 'closed';

export interface ICashMovement {
  type:   CashMovementType;
  amount: number;
  reason: string;
  at:     Date;
  by:     mongoose.Types.ObjectId;
}

export interface ICashSession extends Document {
  sessionNumber: string;
  cashier:       mongoose.Types.ObjectId;
  status:        CashSessionStatus;
  openedAt:      Date;
  /** Fond de caisse constaté à l'ouverture */
  openingFloat:  number;
  movements:     ICashMovement[];
  closedAt?:     Date;
  /** Montant théorique calculé à la clôture (fond + encaissements + mouvements) */
  expectedCash?: number;
  /** Montant réellement compté dans le tiroir */
  countedCash?:  number;
  /** countedCash - expectedCash : négatif = manquant */
  variance?:     number;
  closingNotes?: string;
  closedBy?:     mongoose.Types.ObjectId;
  createdAt:     Date;
}

const MovementSchema = new Schema<ICashMovement>({
  type:   { type: String, required: true, enum: ['in','out'] },
  amount: { type: Number, required: true, min: 1 },
  reason: { type: String, required: true, trim: true },
  at:     { type: Date,   required: true, default: Date.now },
  by:     { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { _id: false });

const CashSessionSchema = new Schema<ICashSession>({
  sessionNumber: { type: String, required: true, unique: true },
  cashier:       { type: Schema.Types.ObjectId, ref: 'User', required: true },
  status:        { type: String, enum: ['open','closed'], default: 'open' },
  openedAt:      { type: Date, required: true, default: Date.now },
  openingFloat:  { type: Number, required: true, min: 0, default: 0 },
  movements:     { type: [MovementSchema], default: [] },
  closedAt:      { type: Date },
  expectedCash:  { type: Number, min: 0 },
  countedCash:   { type: Number, min: 0 },
  variance:      { type: Number },
  closingNotes:  { type: String, trim: true },
  closedBy:      { type: Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

CashSessionSchema.index({ openedAt: -1 });
// Une seule session ouverte par caissier
CashSessionSchema.index({ cashier: 1, status: 1 });

export const CashSession = mongoose.model<ICashSession>('CashSession', CashSessionSchema);
