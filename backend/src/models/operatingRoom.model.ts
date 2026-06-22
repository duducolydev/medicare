import { Schema, model, Document } from 'mongoose';

export type ORStatus = 'available' | 'maintenance' | 'reserved';

export interface IOperatingRoom extends Document {
  name:       string;
  code:       string;
  specialty?: string;
  equipment?: string;
  floor?:     string;
  notes?:     string;
  status:     ORStatus;
  isActive:   boolean;
  createdAt:  Date;
  updatedAt:  Date;
}

const schema = new Schema<IOperatingRoom>({
  name:      { type: String, required: true, trim: true },
  code:      { type: String, required: true, unique: true, trim: true },
  specialty: { type: String, trim: true },
  equipment: { type: String, trim: true },
  floor:     { type: String, trim: true },
  notes:     { type: String, trim: true },
  status:    { type: String, enum: ['available','maintenance','reserved'], default: 'available' },
  isActive:  { type: Boolean, default: true },
}, { timestamps: true });

export const OperatingRoom = model<IOperatingRoom>('OperatingRoom', schema);
