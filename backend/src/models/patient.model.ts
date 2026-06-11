import mongoose, { Document, Schema } from 'mongoose';

export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';
export type Gender = 'M' | 'F' | 'other';

export interface IPatient extends Document {
  user: mongoose.Types.ObjectId;
  patientId: string;
  dateOfBirth: Date;
  gender: Gender;
  bloodGroup?: BloodGroup;
  allergies: string[];
  chronicConditions: string[];
  insurance: { provider: string; memberId: string; coverage: number; expiryDate?: Date };
  address: { street?: string; city: string; region?: string; country: string };
  emergencyContact: { name: string; phone: string; relationship: string };
  isVip: boolean;
  doctors: mongoose.Types.ObjectId[];
  notes?: string;
}

const patientSchema = new Schema<IPatient>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    patientId: { type: String, unique: true },
    dateOfBirth: { type: Date, required: true },
    gender: { type: String, enum: ['M', 'F', 'other'], required: true },
    bloodGroup: { type: String, enum: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] },
    allergies: [String],
    chronicConditions: [String],
    insurance: {
      provider: { type: String, default: '' },
      memberId: { type: String, default: '' },
      coverage: { type: Number, default: 0, min: 0, max: 100 },
      expiryDate: Date,
    },
    address: {
      street: String,
      city: { type: String, default: 'Dakar' },
      region: String,
      country: { type: String, default: 'Sénégal' },
    },
    emergencyContact: {
      name: { type: String, default: '' },
      phone: { type: String, default: '' },
      relationship: { type: String, default: '' },
    },
    isVip: { type: Boolean, default: false },
    doctors: [{ type: Schema.Types.ObjectId, ref: 'Doctor' }],
    notes: String,
  },
  { timestamps: true }
);

patientSchema.pre('save', async function (next) {
  if (!this.patientId) {
    const year = new Date().getFullYear();
    const count = await mongoose.model('Patient').countDocuments();
    this.patientId = `PAT-${year}-${String(count + 1).padStart(4, '0')}`;
  }
  next();
});

export const Patient = mongoose.model<IPatient>('Patient', patientSchema);
