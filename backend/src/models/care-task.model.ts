import mongoose, { Document, Schema } from 'mongoose';

export type CareTaskType   = 'medicament' | 'pansement' | 'perfusion' | 'injection' | 'hygiene' | 'mobilisation' | 'alimentation' | 'autre';
export type CareTaskStatus = 'planifie' | 'fait' | 'manque' | 'annule';

export interface ICareTask extends Document {
  admission:    mongoose.Types.ObjectId;
  type:         CareTaskType;
  label:        string;
  scheduledAt:  Date;
  status:       CareTaskStatus;
  completedAt?: Date;
  completedBy?: mongoose.Types.ObjectId;
  notes?:       string;
  createdBy:    mongoose.Types.ObjectId;
}

const CareTaskSchema = new Schema<ICareTask>({
  admission:    { type: Schema.Types.ObjectId, ref: 'Admission', required: true },
  type:         { type: String, enum: ['medicament', 'pansement', 'perfusion', 'injection', 'hygiene', 'mobilisation', 'alimentation', 'autre'], required: true },
  label:        { type: String, required: true, trim: true },
  scheduledAt:  { type: Date, required: true },
  status:       { type: String, enum: ['planifie', 'fait', 'manque', 'annule'], default: 'planifie' },
  completedAt:  Date,
  completedBy:  { type: Schema.Types.ObjectId, ref: 'User' },
  notes:        { type: String, trim: true },
  createdBy:    { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

CareTaskSchema.index({ admission: 1, scheduledAt: 1 });
CareTaskSchema.index({ status: 1, scheduledAt: 1 });

export const CareTask = mongoose.model<ICareTask>('CareTask', CareTaskSchema);
