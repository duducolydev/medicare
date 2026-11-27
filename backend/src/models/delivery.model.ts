import { Schema, model, Document, Types } from 'mongoose';

export type DeliveryType   = 'vaginal' | 'cesarean' | 'forceps' | 'vacuum';
export type DeliveryStatus = 'in-progress' | 'completed';

export interface IDelivery extends Document {
  deliveryNumber: string;
  pregnancy:      Types.ObjectId;
  patient:        Types.ObjectId;
  deliveryDate:   Date;
  deliveryType:   DeliveryType;
  status:         DeliveryStatus;
  babyGender?:    'male' | 'female';
  babyWeight?:    number;
  babyHeight?:    number;
  apgar1?:        number;
  apgar5?:        number;
  complications?: string;
  doctor:         Types.ObjectId;
  notes?:         string;
  /** Honoraires de l'accouchement, utilisés pour la facturation (0 = non facturé) */
  fee:            number;
  createdBy:      Types.ObjectId;
}

const schema = new Schema<IDelivery>({
  deliveryNumber: { type: String, required: true, unique: true },
  pregnancy:      { type: Schema.Types.ObjectId, ref: 'Pregnancy', required: true },
  patient:        { type: Schema.Types.ObjectId, ref: 'Patient',   required: true },
  deliveryDate:   { type: Date, required: true },
  deliveryType:   { type: String, enum: ['vaginal','cesarean','forceps','vacuum'], required: true },
  status:         { type: String, enum: ['in-progress','completed'], default: 'in-progress' },
  babyGender:     { type: String, enum: ['male','female'] },
  babyWeight:     { type: Number, min: 0 },
  babyHeight:     { type: Number, min: 0 },
  apgar1:         { type: Number, min: 0, max: 10 },
  apgar5:         { type: Number, min: 0, max: 10 },
  complications:  { type: String, trim: true },
  doctor:         { type: Schema.Types.ObjectId, ref: 'Doctor', required: true },
  notes:          { type: String, trim: true },
  fee:            { type: Number, default: 0, min: 0 },
  createdBy:      { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

export const Delivery = model<IDelivery>('Delivery', schema);
