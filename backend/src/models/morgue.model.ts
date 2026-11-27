import mongoose, { Schema, Document } from 'mongoose';

export type BodyStatus        = 'admitted' | 'released' | 'transferred';
export type DeathCircumstance = 'natural' | 'accidental' | 'undetermined' | 'judicial';

export interface IMorgueBody extends Document {
  bodyNumber:              string;
  lastName:                string;
  firstName:               string;
  gender:                  'M' | 'F' | 'unknown';
  dateOfBirth?:            Date;
  dateOfDeath:             Date;
  circumstance:            DeathCircumstance;
  causeOfDeath?:           string;
  slot:                    string;
  status:                  BodyStatus;
  patient?:                mongoose.Types.ObjectId;
  /** Passage aux urgences dont le décès est à l'origine de cet enregistrement. */
  emergency?:              mongoose.Types.ObjectId;
  admittedAt:              Date;
  admittedBy:              mongoose.Types.ObjectId;
  doctorDeclarant?:        mongoose.Types.ObjectId;
  deathCertificateNumber?: string;
  releasedAt?:             Date;
  releasedTo?:             string;
  releasedBy?:             mongoose.Types.ObjectId;
  transferredTo?:          string;
  notes?:                  string;
}

const MorgueBodySchema = new Schema<IMorgueBody>({
  bodyNumber:              { type: String, required: true, unique: true },
  lastName:                { type: String, required: true, trim: true },
  firstName:               { type: String, required: true, trim: true },
  gender:                  { type: String, enum: ['M', 'F', 'unknown'], default: 'unknown' },
  dateOfBirth:             { type: Date },
  dateOfDeath:             { type: Date, required: true },
  circumstance:            { type: String, enum: ['natural', 'accidental', 'undetermined', 'judicial'], default: 'natural' },
  causeOfDeath:            { type: String, trim: true },
  slot:                    { type: String, required: true, trim: true },
  status:                  { type: String, enum: ['admitted', 'released', 'transferred'], default: 'admitted' },
  patient:                 { type: Schema.Types.ObjectId, ref: 'Patient' },
  emergency:               { type: Schema.Types.ObjectId, ref: 'Emergency' },
  admittedAt:              { type: Date, default: Date.now },
  admittedBy:              { type: Schema.Types.ObjectId, ref: 'User', required: true },
  doctorDeclarant:         { type: Schema.Types.ObjectId, ref: 'User' },
  deathCertificateNumber:  { type: String, trim: true },
  releasedAt:              { type: Date },
  releasedTo:              { type: String, trim: true },
  releasedBy:              { type: Schema.Types.ObjectId, ref: 'User' },
  transferredTo:           { type: String, trim: true },
  notes:                   { type: String, trim: true },
}, { timestamps: true });

MorgueBodySchema.index({ status: 1, admittedAt: -1 });
MorgueBodySchema.index({ lastName: 1, firstName: 1 });
MorgueBodySchema.index({ emergency: 1 });
// Une case ne peut contenir qu'un seul corps à la fois.
MorgueBodySchema.index({ slot: 1 }, { unique: true, partialFilterExpression: { status: 'admitted' } });

export const MorgueBody = mongoose.model<IMorgueBody>('MorgueBody', MorgueBodySchema);
