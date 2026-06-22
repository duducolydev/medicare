import mongoose, { Schema, Document } from 'mongoose';

export type EquipmentStatus   = 'operational' | 'maintenance' | 'broken' | 'retired';
export type EquipmentCategory = 'diagnostic' | 'therapeutic' | 'surgical' | 'laboratory' | 'it' | 'furniture' | 'vehicle' | 'other';

export interface IMaintenanceRecord {
  _id?:        mongoose.Types.ObjectId;
  date:        Date;
  type:        'preventive' | 'corrective' | 'calibration';
  description: string;
  cost?:       number;
  provider?:   string;
  nextDueDate?: Date;
  performedBy: mongoose.Types.ObjectId;
}

export interface IEquipment extends Document {
  equipmentNumber:  string;
  name:             string;
  category:         EquipmentCategory;
  brand?:           string;
  modelName?:       string;
  serialNumber?:    string;
  status:           EquipmentStatus;
  location:         string;
  purchaseDate?:    Date;
  purchasePrice?:   number;
  warrantyExpiry?:  Date;
  lastMaintenanceAt?: Date;
  nextMaintenanceAt?: Date;
  maintenanceHistory: IMaintenanceRecord[];
  notes?:           string;
  isActive:         boolean;
}

const MaintenanceSchema = new Schema<IMaintenanceRecord>({
  date:        { type: Date, required: true },
  type:        { type: String, enum: ['preventive','corrective','calibration'], required: true },
  description: { type: String, required: true, trim: true },
  cost:        { type: Number, min: 0 },
  provider:    { type: String, trim: true },
  nextDueDate: { type: Date },
  performedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { _id: true });

const EquipmentSchema = new Schema<IEquipment>({
  equipmentNumber: { type: String, required: true, unique: true },
  name:            { type: String, required: true, trim: true },
  category:        { type: String, required: true, enum: ['diagnostic','therapeutic','surgical','laboratory','it','furniture','vehicle','other'] },
  brand:           { type: String, trim: true },
  modelName:       { type: String, trim: true },
  serialNumber:    { type: String, trim: true },
  status:          { type: String, enum: ['operational','maintenance','broken','retired'], default: 'operational' },
  location:        { type: String, required: true, trim: true },
  purchaseDate:    { type: Date },
  purchasePrice:   { type: Number, min: 0 },
  warrantyExpiry:  { type: Date },
  lastMaintenanceAt:  { type: Date },
  nextMaintenanceAt:  { type: Date },
  maintenanceHistory: [MaintenanceSchema],
  notes:           { type: String, trim: true },
  isActive:        { type: Boolean, default: true },
}, { timestamps: true });

EquipmentSchema.index({ status: 1, category: 1 });
EquipmentSchema.index({ nextMaintenanceAt: 1 });

export const Equipment = mongoose.model<IEquipment>('Equipment', EquipmentSchema);
