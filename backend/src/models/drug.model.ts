import mongoose, { Document, Schema } from 'mongoose';

export type DrugForm =
  | 'comprimé' | 'gélule'    | 'sirop'      | 'injectable'
  | 'pommade'  | 'suppositoire' | 'patch'    | 'collyre'
  | 'suspension' | 'autre';

export type DrugCategory =
  | 'antibiotique'     | 'antalgique'       | 'antihypertenseur'
  | 'antidiabétique'   | 'antipaludéen'     | 'cardiovasculaire'
  | 'neurologie'       | 'gynécologie'      | 'gastroenterologie'
  | 'respiratoire'     | 'autre';

export interface IDrug extends Document {
  name:                 string;
  brandName?:           string;
  form:                 DrugForm;
  formLabel?:           string;
  dosage?:              string;
  unit:                 string;
  category:             DrugCategory;
  categoryLabel?:       string;
  description?:         string;
  requiresPrescription: boolean;
  alertThreshold:       number;
  defaultSalePrice:     number;
  isActive:             boolean;
}

const DrugSchema = new Schema<IDrug>({
  name:                 { type: String, required: true, trim: true },
  brandName:            { type: String, trim: true },
  form:                 { type: String, enum: ['comprimé','gélule','sirop','injectable','pommade','suppositoire','patch','collyre','suspension','autre'], required: true },
  formLabel:            { type: String, trim: true },
  dosage:               { type: String, trim: true },
  unit:                 { type: String, required: true, trim: true, default: 'unité' },
  category:             { type: String, enum: ['antibiotique','antalgique','antihypertenseur','antidiabétique','antipaludéen','cardiovasculaire','neurologie','gynécologie','gastroenterologie','respiratoire','autre'], required: true },
  categoryLabel:        { type: String, trim: true },
  description:          { type: String },
  requiresPrescription: { type: Boolean, default: true },
  alertThreshold:       { type: Number, default: 10, min: 0 },
  defaultSalePrice:     { type: Number, required: true, min: 0 },
  isActive:             { type: Boolean, default: true },
}, { timestamps: true });

DrugSchema.index({ name: 1 });
DrugSchema.index({ category: 1, isActive: 1 });

export const Drug = mongoose.model<IDrug>('Drug', DrugSchema);
