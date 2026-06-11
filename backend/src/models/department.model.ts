import mongoose, { Document, Schema } from 'mongoose';

export interface IDepartment extends Document {
  name: string;
  code: string;
  icon: string;
  description?: string;
  headDoctor?: mongoose.Types.ObjectId;
  capacity: number;
  floor?: string;
  phone?: string;
  isActive: boolean;
}

const departmentSchema = new Schema<IDepartment>(
  {
    name: { type: String, required: true, unique: true },
    code: { type: String, required: true, unique: true, lowercase: true },
    icon: { type: String, default: 'stethoscope' },
    description: String,
    headDoctor: { type: Schema.Types.ObjectId, ref: 'Doctor' },
    capacity: { type: Number, default: 10 },
    floor: String,
    phone: String,
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Department = mongoose.model<IDepartment>('Department', departmentSchema);
