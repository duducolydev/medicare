import mongoose, { Document, Schema } from 'mongoose';

/**
 * Dossier d'admission (bureau des entrées).
 *
 * L'Hospitalisation gérait l'occupation des lits, mais rien ne couvrait ce qui
 * se passe avant l'entrée du patient : admission programmée à préparer,
 * vérification de la couverture, acompte à encaisser, pièces à signer. Ces
 * formalités se tenaient sur des cahiers.
 *
 * Le dossier suit le patient de la demande jusqu'au lit : une fois les
 * formalités remplies, « admettre » crée l'hospitalisation réelle
 * (`Admission`) et affecte le lit, sans double saisie.
 */

export type AdmissionRequestType   = 'programmee' | 'urgence' | 'transfert' | 'consultation';
export type AdmissionRequestStatus = 'pending' | 'approved' | 'admitted' | 'refused' | 'cancelled';
export type AdmissionOrigin        = 'domicile' | 'urgences' | 'consultation' | 'autre-structure' | 'transfert-interne';

/** Pièces et contrôles exigés avant l'entrée. */
export interface IFormalities {
  identityVerified:   boolean;
  consentSigned:      boolean;
  insuranceVerified:  boolean;
  depositSettled:     boolean;
}

export interface IAdmissionRequest extends Document {
  requestNumber: string;
  patient:       mongoose.Types.ObjectId;
  type:          AdmissionRequestType;
  status:        AdmissionRequestStatus;

  /** Date d'entrée prévue ; pour une urgence, le moment de la demande */
  plannedDate:   Date;
  department:    mongoose.Types.ObjectId;
  doctor:        mongoose.Types.ObjectId;
  motif:         string;
  diagnosis?:    string;
  /** Durée de séjour estimée, en nuits : sert au calcul de l'acompte */
  expectedDays?: number;

  origin:        AdmissionOrigin;
  originDetail?: string;

  /** Couverture relevée au moment de l'admission (le contrat peut changer) */
  insurer?:        mongoose.Types.ObjectId;
  coverageRate?:   number;
  insuranceNote?:  string;

  depositRequired: number;
  depositPaid:     number;

  formalities:   IFormalities;
  accompanyingPerson?: { name?: string; phone?: string; relationship?: string };

  /** Lit souhaité ; l'affectation réelle a lieu à l'admission */
  roomRef?:   mongoose.Types.ObjectId;
  bedNumber?: string;

  /** Hospitalisation créée à l'entrée du patient */
  admission?:  mongoose.Types.ObjectId;
  admittedAt?: Date;

  approvedBy?:    mongoose.Types.ObjectId;
  approvedAt?:    Date;
  refusalReason?: string;
  notes?:         string;
  createdBy:      mongoose.Types.ObjectId;
  createdAt:      Date;
}

const FormalitiesSchema = new Schema<IFormalities>({
  identityVerified:  { type: Boolean, default: false },
  consentSigned:     { type: Boolean, default: false },
  insuranceVerified: { type: Boolean, default: false },
  depositSettled:    { type: Boolean, default: false },
}, { _id: false });

const AdmissionRequestSchema = new Schema<IAdmissionRequest>({
  requestNumber: { type: String, required: true, unique: true },
  patient:       { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
  type:          { type: String, enum: ['programmee','urgence','transfert','consultation'], default: 'programmee' },
  status:        { type: String, enum: ['pending','approved','admitted','refused','cancelled'], default: 'pending' },

  plannedDate:   { type: Date, required: true, default: Date.now },
  department:    { type: Schema.Types.ObjectId, ref: 'Department', required: true },
  doctor:        { type: Schema.Types.ObjectId, ref: 'Doctor', required: true },
  motif:         { type: String, required: true, trim: true },
  diagnosis:     { type: String, trim: true },
  expectedDays:  { type: Number, min: 0 },

  origin:        { type: String, enum: ['domicile','urgences','consultation','autre-structure','transfert-interne'], default: 'domicile' },
  originDetail:  { type: String, trim: true },

  insurer:       { type: Schema.Types.ObjectId, ref: 'Insurer' },
  coverageRate:  { type: Number, min: 0, max: 100 },
  insuranceNote: { type: String, trim: true },

  depositRequired: { type: Number, required: true, min: 0, default: 0 },
  depositPaid:     { type: Number, required: true, min: 0, default: 0 },

  formalities:   { type: FormalitiesSchema, default: () => ({}) },
  accompanyingPerson: {
    name:         { type: String, trim: true },
    phone:        { type: String, trim: true },
    relationship: { type: String, trim: true },
  },

  roomRef:    { type: Schema.Types.ObjectId, ref: 'Room' },
  bedNumber:  { type: String, trim: true },

  admission:  { type: Schema.Types.ObjectId, ref: 'Admission' },
  admittedAt: { type: Date },

  approvedBy:    { type: Schema.Types.ObjectId, ref: 'User' },
  approvedAt:    { type: Date },
  refusalReason: { type: String, trim: true },
  notes:         { type: String, trim: true },
  createdBy:     { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

AdmissionRequestSchema.index({ status: 1, plannedDate: 1 });
AdmissionRequestSchema.index({ patient: 1, createdAt: -1 });
AdmissionRequestSchema.index({ department: 1, status: 1 });

/** Reste à verser sur l'acompte. */
AdmissionRequestSchema.virtual('depositBalance').get(function (this: IAdmissionRequest) {
  return Math.max(0, this.depositRequired - this.depositPaid);
});

AdmissionRequestSchema.set('toJSON',   { virtuals: true });
AdmissionRequestSchema.set('toObject', { virtuals: true });

export const AdmissionRequest = mongoose.model<IAdmissionRequest>('AdmissionRequest', AdmissionRequestSchema);
