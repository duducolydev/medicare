import mongoose, { Schema, Document } from 'mongoose';

export type LabCategory =
  | 'hematologie' | 'biochimie'    | 'microbiologie'
  | 'immunologie' | 'hormonologie' | 'coagulation'
  | 'urologie'    | 'parasitologie'| 'autre';

export interface ILabTest extends Document {
  name:            string;
  code:            string;
  category:        LabCategory;
  categoryLabel?:  string;
  description?:    string;
  unit?:           string;
  normalRange?: {
    min?:  number;
    max?:  number;
    text?: string;
  };
  price:           number;
  turnaroundHours: number;
  isActive:        boolean;
}

const LabTestSchema = new Schema<ILabTest>({
  name:        { type: String, required: true, trim: true },
  code:        { type: String, required: true, trim: true, uppercase: true },
  category:      { type: String, required: true, enum: ['hematologie','biochimie','microbiologie','immunologie','hormonologie','coagulation','urologie','parasitologie','autre'] },
  categoryLabel: { type: String, trim: true },
  description:   { type: String, trim: true },
  unit:        { type: String, trim: true },
  normalRange: {
    min:  { type: Number },
    max:  { type: Number },
    text: { type: String },
  },
  price:           { type: Number, required: true, min: 0 },
  turnaroundHours: { type: Number, required: true, default: 24 },
  isActive:        { type: Boolean, default: true },
}, { timestamps: true });

LabTestSchema.index({ code: 1 }, { unique: true });
LabTestSchema.index({ category: 1, isActive: 1 });

export const LabTest = mongoose.model<ILabTest>('LabTest', LabTestSchema);
