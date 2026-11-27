import { Schema, model, Document, Types } from 'mongoose';

export type InterventionStatus   = 'scheduled' | 'in-progress' | 'completed' | 'cancelled' | 'postponed';
export type InterventionPriority = 'elective' | 'urgent' | 'emergency';
export type AnesthesiaType       = 'general' | 'local' | 'spinal' | 'epidural' | 'none';

export interface IBlocIntervention extends Document {
  interventionNumber: string;
  patient:            Types.ObjectId;
  surgeon:            Types.ObjectId;
  anesthesiologist?:  Types.ObjectId;
  assistants:         Types.ObjectId[];
  interventionType:   string;
  room:               Types.ObjectId;
  scheduledAt:        Date;
  estimatedDuration:  number;
  status:             InterventionStatus;
  priority:           InterventionPriority;
  anesthesiaType:     AnesthesiaType;
  preOpNotes?:        string;
  postOpNotes?:       string;
  complications?:     string;
  actualStartAt?:     Date;
  actualEndAt?:       Date;
  /** Honoraires de l'acte opératoire, utilisés pour la facturation (0 = non facturé) */
  fee:                number;
  createdBy:          Types.ObjectId;
  createdAt:          Date;
  updatedAt:          Date;
}

const schema = new Schema<IBlocIntervention>({
  interventionNumber: { type: String, required: true, unique: true },
  patient:            { type: Schema.Types.ObjectId, ref: 'Patient',  required: true },
  surgeon:            { type: Schema.Types.ObjectId, ref: 'Doctor',   required: true },
  anesthesiologist:   { type: Schema.Types.ObjectId, ref: 'Doctor' },
  assistants:         [{ type: Schema.Types.ObjectId, ref: 'Doctor' }],
  interventionType:   { type: String, required: true, trim: true },
  room:               { type: Schema.Types.ObjectId, ref: 'OperatingRoom', required: true },
  scheduledAt:        { type: Date, required: true },
  estimatedDuration:  { type: Number, required: true, min: 5 },
  status:             { type: String, enum: ['scheduled','in-progress','completed','cancelled','postponed'], default: 'scheduled' },
  priority:           { type: String, enum: ['elective','urgent','emergency'], default: 'elective' },
  anesthesiaType:     { type: String, enum: ['general','local','spinal','epidural','none'], default: 'general' },
  preOpNotes:         { type: String, trim: true },
  postOpNotes:        { type: String, trim: true },
  complications:      { type: String, trim: true },
  actualStartAt:      { type: Date },
  actualEndAt:        { type: Date },
  fee:                { type: Number, default: 0, min: 0 },
  createdBy:          { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

schema.index({ scheduledAt: 1 });
schema.index({ status: 1 });
schema.index({ patient: 1 });

export const BlocIntervention = model<IBlocIntervention>('BlocIntervention', schema);
