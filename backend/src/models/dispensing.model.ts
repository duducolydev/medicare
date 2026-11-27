import mongoose, { Document, Schema } from 'mongoose';

export type DispensingStatus = 'completed' | 'cancelled';

export interface IDispensingItem {
  drug:       mongoose.Types.ObjectId;
  batch:      mongoose.Types.ObjectId;
  quantity:   number;
  unitPrice:  number;
  totalPrice: number;
}

export interface IDispensing extends Document {
  dispensingNumber: string;
  patient:          mongoose.Types.ObjectId;
  dispensedBy:      mongoose.Types.ObjectId;
  consultation?:    mongoose.Types.ObjectId;
  emergency?:       mongoose.Types.ObjectId;
  items:            IDispensingItem[];
  totalAmount:      number;
  status:           DispensingStatus;
  notes?:           string;
  dispensedAt:      Date;
}

const DispensingItemSchema = new Schema<IDispensingItem>({
  drug:       { type: Schema.Types.ObjectId, ref: 'Drug',       required: true },
  batch:      { type: Schema.Types.ObjectId, ref: 'StockBatch', required: true },
  quantity:   { type: Number, required: true, min: 1 },
  unitPrice:  { type: Number, required: true, min: 0 },
  totalPrice: { type: Number, required: true, min: 0 },
}, { _id: false });

const DispensingSchema = new Schema<IDispensing>({
  dispensingNumber: { type: String, required: true, unique: true },
  patient:          { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
  dispensedBy:      { type: Schema.Types.ObjectId, ref: 'User',    required: true },
  consultation:     { type: Schema.Types.ObjectId, ref: 'MedicalRecord' },
  emergency:        { type: Schema.Types.ObjectId, ref: 'Emergency' },
  items:            [DispensingItemSchema],
  totalAmount:      { type: Number, required: true, min: 0 },
  status:           { type: String, enum: ['completed','cancelled'], default: 'completed' },
  notes:            { type: String },
  dispensedAt:      { type: Date, default: Date.now },
}, { timestamps: true });

DispensingSchema.index({ patient: 1, dispensedAt: -1 });
DispensingSchema.index({ dispensedAt: -1 });

export const Dispensing = mongoose.model<IDispensing>('Dispensing', DispensingSchema);
