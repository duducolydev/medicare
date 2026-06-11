import mongoose, { Schema, Document } from 'mongoose';

export type LabUrgency        = 'routine' | 'urgent' | 'stat';
export type LabRequestStatus  = 'requested' | 'sample-collected' | 'in-progress' | 'completed' | 'cancelled';
export type LabTestItemStatus = 'pending'   | 'completed';
export type LabFlag           = 'H' | 'L' | 'HH' | 'LL' | 'POS' | 'NEG';

export interface ILabTestResult {
  value:         string;
  numericValue?: number;
  isAbnormal:    boolean;
  flag?:         LabFlag;
  comment?:      string;
  enteredBy?:    mongoose.Types.ObjectId;
  enteredAt?:    Date;
}

export interface ILabTestItem {
  test:    mongoose.Types.ObjectId;
  status:  LabTestItemStatus;
  result?: ILabTestResult;
}

export interface ILabRequest extends Document {
  requestNumber:      string;
  patient:            mongoose.Types.ObjectId;
  doctor:             mongoose.Types.ObjectId;
  consultation?:      mongoose.Types.ObjectId;
  emergency?:         mongoose.Types.ObjectId;
  urgency:            LabUrgency;
  status:             LabRequestStatus;
  clinicalInfo?:      string;
  tests:              ILabTestItem[];
  sampleCollectedAt?: Date;
  completedAt?:       Date;
  notes?:             string;
  requestedBy:        mongoose.Types.ObjectId;
}

const TestResultSchema = new Schema<ILabTestResult>({
  value:         { type: String, required: true },
  numericValue:  { type: Number },
  isAbnormal:    { type: Boolean, default: false },
  flag:          { type: String, enum: ['H','L','HH','LL','POS','NEG'] },
  comment:       { type: String },
  enteredBy:     { type: Schema.Types.ObjectId, ref: 'User' },
  enteredAt:     { type: Date },
}, { _id: false });

const TestItemSchema = new Schema<ILabTestItem>({
  test:   { type: Schema.Types.ObjectId, ref: 'LabTest', required: true },
  status: { type: String, enum: ['pending','completed'], default: 'pending' },
  result: { type: TestResultSchema },
}, { _id: false });

const LabRequestSchema = new Schema<ILabRequest>({
  requestNumber:      { type: String, required: true, unique: true },
  patient:            { type: Schema.Types.ObjectId, ref: 'Patient',      required: true },
  doctor:             { type: Schema.Types.ObjectId, ref: 'Doctor',       required: true },
  consultation:       { type: Schema.Types.ObjectId, ref: 'MedicalRecord' },
  emergency:          { type: Schema.Types.ObjectId, ref: 'Emergency' },
  urgency:            { type: String, required: true, enum: ['routine','urgent','stat'], default: 'routine' },
  status:             { type: String, required: true, enum: ['requested','sample-collected','in-progress','completed','cancelled'], default: 'requested' },
  clinicalInfo:       { type: String, trim: true },
  tests:              [TestItemSchema],
  sampleCollectedAt:  { type: Date },
  completedAt:        { type: Date },
  notes:              { type: String },
  requestedBy:        { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

LabRequestSchema.index({ patient: 1, createdAt: -1 });
LabRequestSchema.index({ doctor: 1,  createdAt: -1 });
LabRequestSchema.index({ status: 1,  createdAt: -1 });

export const LabRequest = mongoose.model<ILabRequest>('LabRequest', LabRequestSchema);
