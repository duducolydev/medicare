import mongoose, { Document, Schema } from 'mongoose';
import type { InvoiceLineType } from './invoice.model';

/**
 * Organisme payeur : assurance privée, IPM, mutuelle de santé, ONG ou
 * convention d'État.
 *
 * Avant ce référentiel, l'assureur n'était qu'une chaîne saisie à la main sur
 * le dossier patient (« IPM Sonatel », « ipm sonatel »…), ce qui rendait
 * impossible le suivi des créances et des bordereaux de remboursement.
 *
 * La couverture se définit par type d'acte : une mutuelle peut prendre en
 * charge 80 % des consultations et 0 % de la pharmacie. `ceiling` plafonne la
 * part payeur pour l'acte concerné.
 */

export type InsurerType = 'assurance' | 'ipm' | 'mutuelle' | 'ong' | 'etat';

/** `all` sert de règle par défaut pour les actes sans règle propre. */
export type CoverageScope = InvoiceLineType | 'all';

export interface ICoverageRule {
  lineType: CoverageScope;
  coverage: number;
  ceiling?: number;
}

export interface IInsurer extends Document {
  name:             string;
  code:             string;
  type:             InsurerType;
  /** N° de la convention signée avec l'établissement */
  agreementNumber?: string;
  /** Taux appliqué quand aucune règle ne couvre l'acte */
  defaultCoverage:  number;
  rules:            ICoverageRule[];
  contactName?:     string;
  phone?:           string;
  email?:           string;
  address?:         string;
  /** Délai de règlement conventionnel, en jours : sert à dater l'échéance des bordereaux */
  paymentTermDays:  number;
  validFrom?:       Date;
  validUntil?:      Date;
  isActive:         boolean;
  notes?:           string;
  createdBy?:       mongoose.Types.ObjectId;
  createdAt:        Date;
}

const RuleSchema = new Schema<ICoverageRule>({
  lineType: { type: String, required: true, enum: ['all','consultation','lab','pharmacy','hospitalisation','bloc','imagerie','maternite','other'] },
  coverage: { type: Number, required: true, min: 0, max: 100 },
  ceiling:  { type: Number, min: 0 },
}, { _id: false });

const InsurerSchema = new Schema<IInsurer>({
  name:            { type: String, required: true, trim: true },
  code:            { type: String, required: true, trim: true, uppercase: true, unique: true },
  type:            { type: String, required: true, enum: ['assurance','ipm','mutuelle','ong','etat'], default: 'assurance' },
  agreementNumber: { type: String, trim: true },
  defaultCoverage: { type: Number, required: true, min: 0, max: 100, default: 80 },
  rules:           { type: [RuleSchema], default: [] },
  contactName:     { type: String, trim: true },
  phone:           { type: String, trim: true },
  email:           { type: String, trim: true, lowercase: true },
  address:         { type: String, trim: true },
  paymentTermDays: { type: Number, required: true, min: 0, default: 30 },
  validFrom:       { type: Date },
  validUntil:      { type: Date },
  isActive:        { type: Boolean, default: true },
  notes:           { type: String, trim: true },
  createdBy:       { type: Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

InsurerSchema.index({ name: 1 });
InsurerSchema.index({ isActive: 1, name: 1 });

/**
 * Taux de prise en charge applicable à un type d'acte :
 * règle spécifique, sinon règle « tous actes », sinon taux par défaut.
 */
InsurerSchema.methods.coverageFor = function (lineType: string): { coverage: number; ceiling?: number } {
  const exact = this.rules.find((r: ICoverageRule) => r.lineType === lineType);
  if (exact) return { coverage: exact.coverage, ceiling: exact.ceiling };
  const all = this.rules.find((r: ICoverageRule) => r.lineType === 'all');
  if (all) return { coverage: all.coverage, ceiling: all.ceiling };
  return { coverage: this.defaultCoverage };
};

export const Insurer = mongoose.model<IInsurer>('Insurer', InsurerSchema);
