import mongoose, { Document, Schema } from 'mongoose';
import { nextSequence, maxExistingSeq } from './counter.model';

export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';
export type Gender = 'M' | 'F' | 'other';

/** D'où vient la déclaration de décès. */
export type DeathSource = 'urgences' | 'hospitalisation' | 'morgue' | 'manuel';

/**
 * Décès du patient. Absent tant que le patient est vivant : un dossier
 * marqué décédé n'accepte plus de RDV, d'admission, ni de rappel automatique.
 */
export interface IPatientDeath {
  date:        Date;
  cause?:      string;
  source:      DeathSource;
  recordedBy?: mongoose.Types.ObjectId;
}

export interface IPatient extends Document {
  user: mongoose.Types.ObjectId;
  patientId: string;
  dateOfBirth: Date;
  gender: Gender;
  bloodGroup?: BloodGroup;
  allergies: string[];
  chronicConditions: string[];
  /**
   * `insurer` référence le référentiel Assurances ; `provider` conserve le nom
   * en clair pour les dossiers saisis avant le référentiel et pour les
   * organismes hors convention.
   */
  insurance: { provider: string; memberId: string; coverage: number; expiryDate?: Date; insurer?: mongoose.Types.ObjectId };
  address: { street?: string; city: string; region?: string; country: string };
  emergencyContact: { name: string; phone: string; relationship: string };
  isVip: boolean;
  doctors: mongoose.Types.ObjectId[];
  notes?: string;
  deceased?: IPatientDeath;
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
      insurer:  { type: Schema.Types.ObjectId, ref: 'Insurer' },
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
    // Reste absent tant que le patient est vivant (minimize retire l'objet vide).
    deceased: {
      date:       { type: Date },
      cause:      { type: String, trim: true },
      source:     { type: String, enum: ['urgences', 'hospitalisation', 'morgue', 'manuel'] },
      recordedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    },
  },
  { timestamps: true }
);

patientSchema.pre('save', async function (next) {
  if (!this.patientId) {
    const year   = new Date().getFullYear();
    const prefix = `PAT-${year}-`;
    this.patientId = await nextSequence(
      'patient:' + year, prefix, 4,
      () => maxExistingSeq(mongoose.model('Patient'), 'patientId', prefix),
    );
  }
  next();
});

patientSchema.index({ 'deceased.date': 1 });

export const Patient = mongoose.model<IPatient>('Patient', patientSchema);
