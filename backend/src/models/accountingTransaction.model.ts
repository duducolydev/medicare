import { Schema, model, Document, Types } from 'mongoose';

export type TransactionType   = 'income' | 'expense';
export type PaymentMethod     = 'cash' | 'bank_transfer' | 'check' | 'orange_money' | 'wave' | 'card';
export type TransactionStatus = 'pending' | 'validated' | 'cancelled';

export interface IAccountingTransaction extends Document {
  transactionNumber: string;
  type:              TransactionType;
  category:          string;
  description:       string;
  amount:            number;
  date:              Date;
  paymentMethod:     PaymentMethod;
  reference?:        string;
  status:            TransactionStatus;
  notes?:            string;
  validatedBy?:      Types.ObjectId;
  validatedAt?:      Date;
  patient?:          Types.ObjectId;
  doctor?:           Types.ObjectId;
  department?:       Types.ObjectId;
  createdBy:         Types.ObjectId;
  createdAt:         Date;
}

const schema = new Schema<IAccountingTransaction>({
  transactionNumber: { type: String, required: true, unique: true },
  type:              { type: String, enum: ['income','expense'], required: true },
  category:          { type: String, required: true, trim: true },
  description:       { type: String, required: true, trim: true },
  amount:            { type: Number, required: true, min: 0 },
  date:              { type: Date,   required: true },
  paymentMethod:     { type: String, enum: ['cash','bank_transfer','check','orange_money','wave','card'], required: true },
  reference:         { type: String, trim: true },
  status:            { type: String, enum: ['pending','validated','cancelled'], default: 'pending' },
  notes:             { type: String, trim: true },
  validatedBy:       { type: Schema.Types.ObjectId, ref: 'User' },
  validatedAt:       { type: Date },
  patient:           { type: Schema.Types.ObjectId, ref: 'Patient' },
  doctor:            { type: Schema.Types.ObjectId, ref: 'Doctor' },
  department:        { type: Schema.Types.ObjectId, ref: 'Department' },
  createdBy:         { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

schema.index({ date: -1 });
schema.index({ type: 1, status: 1 });

export const AccountingTransaction = model<IAccountingTransaction>('AccountingTransaction', schema);
