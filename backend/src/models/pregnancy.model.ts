import { Schema, model, Document, Types } from 'mongoose';

export type PregnancyStatus = 'active' | 'delivered' | 'lost' | 'transferred';
export type RiskLevel       = 'low' | 'medium' | 'high';

export interface IPregnancy extends Document {
  pregnancyNumber: string;
  patient:         Types.ObjectId;
  ddr:             Date;
  dpa:             Date;
  gravida:         number;
  para:            number;
  bloodGroup?:     string;
  riskLevel:       RiskLevel;
  riskNotes?:      string;
  status:          PregnancyStatus;
  assignedDoctor?: Types.ObjectId;
  cpnCount:        number;
  notes?:          string;
  createdBy:       Types.ObjectId;
  createdAt:       Date;
}

const schema = new Schema<IPregnancy>({
  pregnancyNumber: { type: String, required: true, unique: true },
  patient:         { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
  ddr:             { type: Date, required: true },
  dpa:             { type: Date, required: true },
  gravida:         { type: Number, default: 1, min: 1 },
  para:            { type: Number, default: 0, min: 0 },
  bloodGroup:      { type: String, trim: true },
  riskLevel:       { type: String, enum: ['low','medium','high'], default: 'low' },
  riskNotes:       { type: String, trim: true },
  status:          { type: String, enum: ['active','delivered','lost','transferred'], default: 'active' },
  assignedDoctor:  { type: Schema.Types.ObjectId, ref: 'Doctor' },
  cpnCount:        { type: Number, default: 0, min: 0 },
  notes:           { type: String, trim: true },
  createdBy:       { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

export const Pregnancy = model<IPregnancy>('Pregnancy', schema);
