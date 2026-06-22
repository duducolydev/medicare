import mongoose, { Schema, Document } from 'mongoose';

export type ImagingUrgency    = 'routine' | 'urgent' | 'stat';
export type ImagingStatus     = 'requested' | 'scheduled' | 'in-progress' | 'completed' | 'cancelled';
export type ImagingExamStatus = 'pending' | 'completed';

export interface IImagingImage {
  url:        string;
  filename:   string;
  uploadedAt: Date;
  uploadedBy: mongoose.Types.ObjectId;
}

export interface IImagingReport {
  text:        string;
  impression?: string;
  enteredBy:   mongoose.Types.ObjectId;
  enteredAt:   Date;
}

export interface IImagingExamItem {
  examType: mongoose.Types.ObjectId;
  status:   ImagingExamStatus;
  images:   IImagingImage[];
  report?:  IImagingReport;
}

export interface IImagingRequest extends Document {
  requestNumber:  string;
  patient:        mongoose.Types.ObjectId;
  doctor:         mongoose.Types.ObjectId;
  consultation?:  mongoose.Types.ObjectId;
  emergency?:     mongoose.Types.ObjectId;
  urgency:        ImagingUrgency;
  status:         ImagingStatus;
  clinicalInfo?:  string;
  exams:          IImagingExamItem[];
  scheduledAt?:   Date;
  completedAt?:   Date;
  notes?:         string;
  requestedBy:    mongoose.Types.ObjectId;
}

const ImageSchema = new Schema<IImagingImage>({
  url:        { type: String, required: true },
  filename:   { type: String, required: true },
  uploadedAt: { type: Date, default: Date.now },
  uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { _id: false });

const ReportSchema = new Schema<IImagingReport>({
  text:        { type: String, required: true },
  impression:  { type: String },
  enteredBy:   { type: Schema.Types.ObjectId, ref: 'User', required: true },
  enteredAt:   { type: Date, default: Date.now },
}, { _id: false });

const ExamItemSchema = new Schema<IImagingExamItem>({
  examType: { type: Schema.Types.ObjectId, ref: 'ImagingExamType', required: true },
  status:   { type: String, enum: ['pending','completed'], default: 'pending' },
  images:   [ImageSchema],
  report:   { type: ReportSchema },
}, { _id: true });

const ImagingRequestSchema = new Schema<IImagingRequest>({
  requestNumber:  { type: String, required: true, unique: true },
  patient:        { type: Schema.Types.ObjectId, ref: 'Patient',      required: true },
  doctor:         { type: Schema.Types.ObjectId, ref: 'Doctor',       required: true },
  consultation:   { type: Schema.Types.ObjectId, ref: 'MedicalRecord' },
  emergency:      { type: Schema.Types.ObjectId, ref: 'Emergency' },
  urgency:        { type: String, required: true, enum: ['routine','urgent','stat'], default: 'routine' },
  status:         { type: String, required: true, enum: ['requested','scheduled','in-progress','completed','cancelled'], default: 'requested' },
  clinicalInfo:   { type: String, trim: true },
  exams:          [ExamItemSchema],
  scheduledAt:    { type: Date },
  completedAt:    { type: Date },
  notes:          { type: String },
  requestedBy:    { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

ImagingRequestSchema.index({ patient: 1, createdAt: -1 });
ImagingRequestSchema.index({ doctor:  1, createdAt: -1 });
ImagingRequestSchema.index({ status:  1, createdAt: -1 });

export const ImagingRequest = mongoose.model<IImagingRequest>('ImagingRequest', ImagingRequestSchema);
