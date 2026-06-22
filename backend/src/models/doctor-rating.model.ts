import mongoose, { Document, Schema } from 'mongoose';

export interface IDoctorRating extends Document {
  doctor:       mongoose.Types.ObjectId;
  patient:      mongoose.Types.ObjectId;
  consultation: mongoose.Types.ObjectId;
  score:        number;
  comment?:     string;
  createdAt:    Date;
}

const DoctorRatingSchema = new Schema<IDoctorRating>(
  {
    doctor:       { type: Schema.Types.ObjectId, ref: 'Doctor', required: true, index: true },
    patient:      { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
    consultation: { type: Schema.Types.ObjectId, ref: 'MedicalRecord', required: true, unique: true },
    score:        { type: Number, required: true, min: 1, max: 5 },
    comment:      { type: String, maxlength: 500 },
  },
  { timestamps: true },
);

DoctorRatingSchema.index({ doctor: 1, patient: 1 });

export const DoctorRating = mongoose.model<IDoctorRating>('DoctorRating', DoctorRatingSchema);
