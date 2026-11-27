import mongoose, { Document, Schema } from 'mongoose';

export interface IMedicalRecord extends Document {
  patient: mongoose.Types.ObjectId;
  doctor: mongoose.Types.ObjectId;
  appointment?: mongoose.Types.ObjectId;
  date: Date;
  type: 'consultation' | 'follow-up' | 'exam' | 'teleconsultation' | 'emergency';
  vitals?: {
    bloodPressure?: string;
    heartRate?: number;
    weight?: number;
    height?: number;
    temperature?: number;
    oxygenSaturation?: number;
    bloodGlucose?: number;
  };
  chiefComplaint?: string;
  diagnosis?: string;
  treatment?: string;
  notes?: string;
  prescriptions: {
    medication: string;
    dosage: string;
    frequency: string;
    duration: string;
    instructions?: string;
    remainingStock?: number;
    /** Médicament du catalogue, quand l'ordonnance a été saisie depuis celui-ci.
     *  Absent = prescription en texte libre (hors catalogue). */
    drug?: mongoose.Types.ObjectId;
    /** Quantité à délivrer, dans l'unité du médicament */
    quantity?: number;
    /** Renseignés à la délivrance : empêchent de délivrer deux fois la même ligne */
    dispensedAt?: Date;
    dispensing?: mongoose.Types.ObjectId;
  }[];
  documents: {
    name: string;
    type: 'lab-result' | 'imaging' | 'prescription' | 'report' | 'other';
    url: string;
    uploadedAt: Date;
  }[];
  followUpDate?: Date;
  isConfidential: boolean;
}

const medicalRecordSchema = new Schema<IMedicalRecord>(
  {
    patient: { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
    doctor: { type: Schema.Types.ObjectId, ref: 'Doctor', required: true },
    appointment: { type: Schema.Types.ObjectId, ref: 'Appointment' },
    date: { type: Date, required: true, default: Date.now },
    type: {
      type: String,
      enum: ['consultation', 'follow-up', 'exam', 'teleconsultation', 'emergency'],
      required: true,
    },
    vitals: {
      bloodPressure: String,
      heartRate: Number,
      weight: Number,
      height: Number,
      temperature: Number,
      oxygenSaturation: Number,
      bloodGlucose: Number,
    },
    chiefComplaint: String,
    diagnosis: String,
    treatment: String,
    notes: String,
    prescriptions: [
      {
        medication: { type: String, required: true },
        dosage: { type: String, required: true },
        frequency: { type: String, required: true },
        duration: { type: String, required: true },
        instructions: String,
        remainingStock: Number,
        drug:        { type: Schema.Types.ObjectId, ref: 'Drug' },
        quantity:    { type: Number, min: 1 },
        dispensedAt: { type: Date },
        dispensing:  { type: Schema.Types.ObjectId, ref: 'Dispensing' },
      },
    ],
    documents: [
      {
        name: { type: String, required: true },
        type: { type: String, enum: ['lab-result', 'imaging', 'prescription', 'report', 'other'] },
        url: { type: String, required: true },
        uploadedAt: { type: Date, default: Date.now },
      },
    ],
    followUpDate: Date,
    isConfidential: { type: Boolean, default: false },
  },
  { timestamps: true }
);

medicalRecordSchema.index({ patient: 1, date: -1 });

export const MedicalRecord = mongoose.model<IMedicalRecord>('MedicalRecord', medicalRecordSchema);
