import mongoose, { Document, Schema } from 'mongoose';

export type PurchaseOrderStatus = 'draft' | 'sent' | 'partially_received' | 'received' | 'cancelled';

export interface IPurchaseOrderItem {
  item:             mongoose.Types.ObjectId;
  quantityOrdered:  number;
  quantityReceived: number;
  unitPrice:        number;
}

export interface IPurchaseOrder extends Document {
  orderNumber:   string;
  supplier:      mongoose.Types.ObjectId;
  items:         IPurchaseOrderItem[];
  status:        PurchaseOrderStatus;
  totalAmount:   number;
  orderDate:     Date;
  expectedDate?: Date;
  receivedDate?: Date;
  notes?:        string;
  createdBy:     mongoose.Types.ObjectId;
}

const PurchaseOrderItemSchema = new Schema<IPurchaseOrderItem>({
  item:             { type: Schema.Types.ObjectId, ref: 'SupplyItem', required: true },
  quantityOrdered:  { type: Number, required: true, min: 1 },
  quantityReceived: { type: Number, default: 0, min: 0 },
  unitPrice:        { type: Number, required: true, min: 0 },
}, { _id: false });

const PurchaseOrderSchema = new Schema<IPurchaseOrder>({
  orderNumber:  { type: String, required: true, unique: true },
  supplier:     { type: Schema.Types.ObjectId, ref: 'Supplier', required: true },
  items:        { type: [PurchaseOrderItemSchema], required: true },
  status:       { type: String, enum: ['draft', 'sent', 'partially_received', 'received', 'cancelled'], default: 'draft' },
  totalAmount:  { type: Number, required: true, min: 0 },
  orderDate:    { type: Date, default: Date.now },
  expectedDate: { type: Date },
  receivedDate: { type: Date },
  notes:        { type: String },
  createdBy:    { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

PurchaseOrderSchema.index({ status: 1, createdAt: -1 });
PurchaseOrderSchema.index({ supplier: 1 });

export const PurchaseOrder = mongoose.model<IPurchaseOrder>('PurchaseOrder', PurchaseOrderSchema);
