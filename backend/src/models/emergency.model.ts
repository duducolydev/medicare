import mongoose, { Schema, Document } from 'mongoose';

export type TriageLevel = 1 | 2 | 3 | 4 | 5;
export type EmergencyStatus = 'waiting' | 'in-progress' | 'discharged';
export type Orientation = 'hospitalisation' | 'consultation' | 'sortie' | 'transfert' | 'deces';

export interface IEmergency extends Document {
  patientName:           string;
  patientAge?:           number;
  patientGender?:        'M' | 'F';
  triageLevel:           TriageLevel;
  status:                EmergencyStatus;
  motif:                 string;
  arrivalTime:           Date;
  vitals?: {
    bloodPressure?:    string;
    heartRate?:        number;
    temperature?:      number;
    oxygenSaturation?: number;
  };
  linkedPatient?:        mongoose.Types.ObjectId;
  assignedDoctor?:       mongoose.Types.ObjectId;
  department?:           mongoose.Types.ObjectId;
  orientation?:          Orientation;
  departmentDestination?: mongoose.Types.ObjectId;
  diagnosisRetenu?:      string;
  ordonnanceSortie?:     string;
  notes?:                string;
  takenInChargeAt?:      Date;
  dischargedAt?:         Date;
  createdBy:             mongoose.Types.ObjectId;
}

const EmergencySchema = new Schema<IEmergency>({
  patientName:     { type: String, required: true, trim: true },
  patientAge:      { type: Number },
  patientGender:   { type: String, enum: ['M', 'F'] },
  triageLevel:     { type: Number, required: true, enum: [1, 2, 3, 4, 5] },
  status:          { type: String, required: true, enum: ['waiting', 'in-progress', 'discharged'], default: 'waiting' },
  motif:           { type: String, required: true, trim: true },
  arrivalTime:     { type: Date, default: () => new Date() },
  vitals: {
    bloodPressure:    String,
    heartRate:        Number,
    temperature:      Number,
    oxygenSaturation: Number,
  },
  linkedPatient:         { type: Schema.Types.ObjectId, ref: 'Patient' },
  assignedDoctor:        { type: Schema.Types.ObjectId, ref: 'Doctor' },
  department:            { type: Schema.Types.ObjectId, ref: 'Department' },
  orientation:           { type: String, enum: ['hospitalisation', 'consultation', 'sortie', 'transfert', 'deces'] },
  departmentDestination: { type: Schema.Types.ObjectId, ref: 'Department' },
  diagnosisRetenu:       { type: String, trim: true },
  ordonnanceSortie:      { type: String, trim: true },
  notes:                 String,
  takenInChargeAt:       Date,
  dischargedAt:          Date,
  createdBy:             { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

export const Emergency = mongoose.model<IEmergency>('Emergency', EmergencySchema);
