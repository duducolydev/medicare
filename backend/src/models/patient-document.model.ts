import mongoose, { Document, Schema } from 'mongoose';

export type DocType =
  | 'ordonnance' | 'analyse' | 'prescription'
  | 'imagerie' | 'rapport' | 'certificat' | 'compte-rendu' | 'autre';

export interface IPatientDocument extends Document {
  patient:       mongoose.Types.ObjectId;
  uploadedBy:    mongoose.Types.ObjectId;
  doctor?:       mongoose.Types.ObjectId;
  type:          DocType;
  title:         string;
  description?:  string;
  filename:      string;
  originalName:  string;
  mimeType:      string;
  size:          number;
  isGenerated:   boolean;
  consultationId?: mongoose.Types.ObjectId;
  createdAt:     Date;
}

const schema = new Schema<IPatientDocument>(
  {
    patient:       { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
    uploadedBy:    { type: Schema.Types.ObjectId, ref: 'User',    required: true },
    doctor:        { type: Schema.Types.ObjectId, ref: 'Doctor' },
    type:          { type: String, enum: ['ordonnance','analyse','prescription','imagerie','rapport','certificat','compte-rendu','autre'], required: true },
    title:         { type: String, required: true },
    description:   String,
    filename:      { type: String, required: true },
    originalName:  { type: String, required: true },
    mimeType:      { type: String, required: true },
    size:          { type: Number, default: 0 },
    isGenerated:   { type: Boolean, default: false },
    consultationId:{ type: Schema.Types.ObjectId, ref: 'MedicalRecord' },
  },
  { timestamps: true }
);

export const PatientDocument = mongoose.model<IPatientDocument>('PatientDocument', schema);
