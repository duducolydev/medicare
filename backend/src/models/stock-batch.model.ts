import mongoose, { Document, Schema } from 'mongoose';

export interface IStockBatch extends Document {
  drug:            mongoose.Types.ObjectId;
  batchNumber:     string;
  expirationDate:  Date;
  quantity:        number;
  initialQuantity: number;
  unitCostPrice:   number;
  unitSalePrice:   number;
  supplier?:       string;
  receivedAt:      Date;
  receivedBy:      mongoose.Types.ObjectId;
  isActive:        boolean;
}

const StockBatchSchema = new Schema<IStockBatch>({
  drug:            { type: Schema.Types.ObjectId, ref: 'Drug',  required: true },
  batchNumber:     { type: String, required: true, trim: true },
  expirationDate:  { type: Date, required: true },
  quantity:        { type: Number, required: true, min: 0 },
  initialQuantity: { type: Number, required: true, min: 0 },
  unitCostPrice:   { type: Number, required: true, min: 0 },
  unitSalePrice:   { type: Number, required: true, min: 0 },
  supplier:        { type: String, trim: true },
  receivedAt:      { type: Date, default: Date.now },
  receivedBy:      { type: Schema.Types.ObjectId, ref: 'User', required: true },
  isActive:        { type: Boolean, default: true },
}, { timestamps: true });

StockBatchSchema.index({ drug: 1, expirationDate: 1 });
StockBatchSchema.index({ drug: 1, quantity: 1, isActive: 1 });

export const StockBatch = mongoose.model<IStockBatch>('StockBatch', StockBatchSchema);
