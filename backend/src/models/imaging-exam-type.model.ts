import mongoose, { Schema, Document } from 'mongoose';

export type ImagingCategory =
  | 'radiologie' | 'scanner' | 'irm' | 'echographie'
  | 'mammographie' | 'scintigraphie' | 'autre';

export interface IImagingExamType extends Document {
  name:             string;
  code:             string;
  category:         ImagingCategory;
  description?:     string;
  bodyPart?:        string;
  price:            number;
  turnaroundHours:  number;
  preparation?:     string;
  isActive:         boolean;
}

const ImagingExamTypeSchema = new Schema<IImagingExamType>({
  name:            { type: String, required: true, trim: true },
  code:            { type: String, required: true, trim: true, uppercase: true },
  category:        { type: String, required: true, enum: ['radiologie','scanner','irm','echographie','mammographie','scintigraphie','autre'] },
  description:     { type: String, trim: true },
  bodyPart:        { type: String, trim: true },
  price:           { type: Number, required: true, min: 0 },
  turnaroundHours: { type: Number, required: true, default: 24 },
  preparation:     { type: String, trim: true },
  isActive:        { type: Boolean, default: true },
}, { timestamps: true });

ImagingExamTypeSchema.index({ code: 1 }, { unique: true });
ImagingExamTypeSchema.index({ category: 1, isActive: 1 });

export const ImagingExamType = mongoose.model<IImagingExamType>('ImagingExamType', ImagingExamTypeSchema);
