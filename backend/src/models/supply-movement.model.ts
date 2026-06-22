import mongoose, { Document, Schema } from 'mongoose';

export type SupplyMovementType = 'entry' | 'exit' | 'adjustment';

export interface ISupplyMovement extends Document {
  item:        mongoose.Types.ObjectId;
  type:        SupplyMovementType;
  quantity:    number;
  reason?:     string;
  reference?:  string;
  performedBy: mongoose.Types.ObjectId;
  createdAt:   Date;
}

const SupplyMovementSchema = new Schema<ISupplyMovement>({
  item:        { type: Schema.Types.ObjectId, ref: 'SupplyItem', required: true },
  type:        { type: String, enum: ['entry', 'exit', 'adjustment'], required: true },
  quantity:    { type: Number, required: true },
  reason:      { type: String },
  reference:   { type: String },
  performedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

SupplyMovementSchema.index({ item: 1, createdAt: -1 });
SupplyMovementSchema.index({ createdAt: -1 });

export const SupplyMovement = mongoose.model<ISupplyMovement>('SupplyMovement', SupplyMovementSchema);
