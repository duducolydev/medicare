import mongoose, { Schema, Document } from 'mongoose';

export type AdmissionStatus = 'admitted' | 'in-care' | 'discharged';
export type AdmissionSource = 'urgences' | 'consultation' | 'direct';

export interface IAdmission extends Document {
  patient:         mongoose.Types.ObjectId;
  doctor:          mongoose.Types.ObjectId;
  department:      mongoose.Types.ObjectId;
  room?:           string;
  roomRef?:        mongoose.Types.ObjectId;
  bedNumber?:      string;
  admissionDate:   Date;
  dischargeDate?:  Date;
  status:          AdmissionStatus;
  motif:           string;
  diagnosis?:      string;
  admissionSource: AdmissionSource;
  vitals?: {
    bloodPressure?:    string;
    heartRate?:        number;
    temperature?:      number;
    oxygenSaturation?: number;
    weight?:           number;
  };
  notes?:          string;
  dischargeNotes?: string;
  createdBy:       mongoose.Types.ObjectId;
}

const AdmissionSchema = new Schema<IAdmission>({
  patient:         { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
  doctor:          { type: Schema.Types.ObjectId, ref: 'Doctor',  required: true },
  department:      { type: Schema.Types.ObjectId, ref: 'Department', required: true },
  room:            { type: String, trim: true },
  roomRef:         { type: Schema.Types.ObjectId, ref: 'Room' },
  bedNumber:       { type: String, trim: true },
  admissionDate:   { type: Date, default: () => new Date() },
  dischargeDate:   { type: Date },
  status:          { type: String, enum: ['admitted', 'in-care', 'discharged'], default: 'admitted' },
  motif:           { type: String, required: true, trim: true },
  diagnosis:       { type: String, trim: true },
  admissionSource: { type: String, enum: ['urgences', 'consultation', 'direct'], default: 'direct' },
  vitals: {
    bloodPressure:    String,
    heartRate:        Number,
    temperature:      Number,
    oxygenSaturation: Number,
    weight:           Number,
  },
  notes:          String,
  dischargeNotes: String,
  createdBy:      { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

AdmissionSchema.index({ patient: 1, status: 1 });
AdmissionSchema.index({ department: 1, status: 1 });
AdmissionSchema.index({ doctor: 1, status: 1 });
AdmissionSchema.index({ admissionDate: -1 });

export const Admission = mongoose.model<IAdmission>('Admission', AdmissionSchema);
