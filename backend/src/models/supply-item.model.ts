import mongoose, { Document, Schema } from 'mongoose';

export type SupplyCategory = 'consommable_medical' | 'materiel' | 'fourniture_bureau' | 'linge_hygiene' | 'autre';

export interface ISupplyItem extends Document {
  name:           string;
  reference?:     string;
  category:       SupplyCategory;
  unit:           string;
  description?:   string;
  alertThreshold: number;
  currentStock:   number;
  unitCostPrice?: number;
  isActive:       boolean;
}

const SupplyItemSchema = new Schema<ISupplyItem>({
  name:           { type: String, required: true, trim: true },
  reference:      { type: String, trim: true },
  category:       { type: String, enum: ['consommable_medical', 'materiel', 'fourniture_bureau', 'linge_hygiene', 'autre'], required: true },
  unit:           { type: String, required: true, trim: true, default: 'unité' },
  description:    { type: String },
  alertThreshold: { type: Number, default: 10, min: 0 },
  currentStock:   { type: Number, default: 0, min: 0 },
  unitCostPrice:  { type: Number, min: 0 },
  isActive:       { type: Boolean, default: true },
}, { timestamps: true });

SupplyItemSchema.index({ name: 1 });
SupplyItemSchema.index({ category: 1, isActive: 1 });

export const SupplyItem = mongoose.model<ISupplyItem>('SupplyItem', SupplyItemSchema);
