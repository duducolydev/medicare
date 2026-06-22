import mongoose, { Document, Schema } from 'mongoose';

export interface ISupplier extends Document {
  name:         string;
  contactName?: string;
  phone?:       string;
  email?:       string;
  address?:     string;
  notes?:       string;
  isActive:     boolean;
}

const SupplierSchema = new Schema<ISupplier>({
  name:        { type: String, required: true, trim: true },
  contactName: { type: String, trim: true },
  phone:       { type: String, trim: true },
  email:       { type: String, trim: true, lowercase: true },
  address:     { type: String, trim: true },
  notes:       { type: String },
  isActive:    { type: Boolean, default: true },
}, { timestamps: true });

SupplierSchema.index({ name: 1 });
SupplierSchema.index({ isActive: 1 });

export const Supplier = mongoose.model<ISupplier>('Supplier', SupplierSchema);
