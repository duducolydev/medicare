import mongoose, { Schema, Document } from 'mongoose';

export type IncidentType     = 'ei' | 'eig' | 'epr' | 'near-miss' | 'autre';
export type IncidentCategory =
  | 'chute' | 'medicament' | 'infection' | 'materiel'
  | 'identification' | 'communication' | 'procedure' | 'autre';
export type IncidentSeverity = 'mineure' | 'moderee' | 'majeure' | 'critique' | 'sentinelle';
export type IncidentStatus   = 'declared' | 'under-analysis' | 'action-plan' | 'closed' | 'cancelled';
export type ActionStatus     = 'pending' | 'in-progress' | 'completed';

export interface IIncidentAction {
  _id?:        mongoose.Types.ObjectId;
  description: string;
  responsible: mongoose.Types.ObjectId;
  dueDate:     Date;
  completedAt?: Date;
  status:      ActionStatus;
}

export interface IIncident extends Document {
  incidentNumber: string;
  title:          string;
  type:           IncidentType;
  category:       IncidentCategory;
  categoryOther?: string;
  severity:       IncidentSeverity;
  status:         IncidentStatus;
  description:    string;
  location:       string;
  occurredAt:     Date;
  patient?:       mongoose.Types.ObjectId;
  declaredBy:     mongoose.Types.ObjectId;
  assignedTo?:    mongoose.Types.ObjectId;
  actions:        IIncidentAction[];
  analysisNotes?: string;
  closedAt?:      Date;
  closedBy?:      mongoose.Types.ObjectId;
  closureNotes?:  string;
  isAnonymous:    boolean;
}

const ActionSchema = new Schema<IIncidentAction>({
  description: { type: String, required: true, trim: true },
  responsible: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  dueDate:     { type: Date, required: true },
  completedAt: { type: Date },
  status:      { type: String, enum: ['pending','in-progress','completed'], default: 'pending' },
}, { _id: true });

const IncidentSchema = new Schema<IIncident>({
  incidentNumber: { type: String, required: true, unique: true },
  title:          { type: String, required: true, trim: true },
  type:           { type: String, required: true, enum: ['ei','eig','epr','near-miss','autre'] },
  category:       { type: String, required: true, enum: ['chute','medicament','infection','materiel','identification','communication','procedure','autre'] },
  categoryOther:  { type: String, trim: true },
  severity:       { type: String, required: true, enum: ['mineure','moderee','majeure','critique','sentinelle'] },
  status:         { type: String, required: true, enum: ['declared','under-analysis','action-plan','closed','cancelled'], default: 'declared' },
  description:    { type: String, required: true, trim: true },
  location:       { type: String, required: true, trim: true },
  occurredAt:     { type: Date, required: true },
  patient:        { type: Schema.Types.ObjectId, ref: 'Patient' },
  declaredBy:     { type: Schema.Types.ObjectId, ref: 'User', required: true },
  assignedTo:     { type: Schema.Types.ObjectId, ref: 'User' },
  actions:        [ActionSchema],
  analysisNotes:  { type: String, trim: true },
  closedAt:       { type: Date },
  closedBy:       { type: Schema.Types.ObjectId, ref: 'User' },
  closureNotes:   { type: String, trim: true },
  isAnonymous:    { type: Boolean, default: false },
}, { timestamps: true });

IncidentSchema.index({ status:   1, createdAt: -1 });
IncidentSchema.index({ category: 1, severity:  1 });
IncidentSchema.index({ declaredBy: 1, createdAt: -1 });

export const Incident = mongoose.model<IIncident>('Incident', IncidentSchema);
