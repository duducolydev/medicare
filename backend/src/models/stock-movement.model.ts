import mongoose, { Document, Schema } from 'mongoose';

export type MovementType = 'entry' | 'dispensing' | 'adjustment' | 'expiry';

export interface IStockMovement extends Document {
  drug:        mongoose.Types.ObjectId;
  batch?:      mongoose.Types.ObjectId;
  type:        MovementType;
  quantity:    number;
  reason?:     string;
  reference?:  string;
  performedBy: mongoose.Types.ObjectId;
  createdAt:   Date;
}

const StockMovementSchema = new Schema<IStockMovement>({
  drug:        { type: Schema.Types.ObjectId, ref: 'Drug',       required: true },
  batch:       { type: Schema.Types.ObjectId, ref: 'StockBatch' },
  type:        { type: String, enum: ['entry','dispensing','adjustment','expiry'], required: true },
  quantity:    { type: Number, required: true },
  reason:      { type: String },
  reference:   { type: String },
  performedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

StockMovementSchema.index({ drug: 1, createdAt: -1 });
StockMovementSchema.index({ createdAt: -1 });

export const StockMovement = mongoose.model<IStockMovement>('StockMovement', StockMovementSchema);
