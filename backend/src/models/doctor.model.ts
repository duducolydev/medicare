import mongoose, { Document, Schema } from 'mongoose';

export interface IDoctor extends Document {
  user: mongoose.Types.ObjectId;
  department: mongoose.Types.ObjectId;
  specialty: string;
  bio?: string;
  experience: number;
  rating: number;
  ratingCount: number;
  consultationFee: number;
  teleconsultationFee?: number;
  licenseNumber: string;
  availability: {
    day: string;
    startTime: string;
    endTime: string;
    slotDuration: number;
    isAvailable: boolean;
  }[];
  isAvailableNow: boolean;
  photo?: string;
  featuredOnHome?: boolean;
}

const doctorSchema = new Schema<IDoctor>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    department: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
    specialty: { type: String, required: true },
    bio: String,
    experience: { type: Number, default: 0 },
    rating: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0 },
    consultationFee: { type: Number, required: true },
    teleconsultationFee: Number,
    licenseNumber: { type: String, required: true, unique: true },
    availability: [
      {
        day: { type: String, enum: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] },
        startTime: String,
        endTime: String,
        slotDuration: { type: Number, default: 30 },
        isAvailable: { type: Boolean, default: true },
      },
    ],
    isAvailableNow:  { type: Boolean, default: false },
    photo:           { type: String },
    featuredOnHome:  { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const Doctor = mongoose.model<IDoctor>('Doctor', doctorSchema);
