import mongoose, { Schema, Document } from 'mongoose';

export type RoomType   = 'standard' | 'private' | 'icu' | 'maternity' | 'observation';
export type RoomStatus = 'available' | 'partial' | 'full' | 'maintenance' | 'reserved';
export type BedStatus  = 'available' | 'occupied' | 'reserved';

export interface IBed {
  number:            string;   // 'A', 'B', 'C'…
  status:            BedStatus;
  currentAdmission?: mongoose.Types.ObjectId;
}

export interface IRoom extends Document {
  number:     string;
  department: mongoose.Types.ObjectId;
  floor?:     string;
  type:       RoomType;
  status:     RoomStatus;
  beds:       IBed[];
  notes?:     string;
  /** Tarif journalier du séjour, utilisé pour facturer l'hospitalisation (0 = non facturé) */
  dailyRate:  number;
}

const BedSchema = new Schema<IBed>({
  number:           { type: String, required: true, trim: true },
  status:           { type: String, enum: ['available', 'occupied', 'reserved'], default: 'available' },
  currentAdmission: { type: Schema.Types.ObjectId, ref: 'Admission' },
}, { _id: false });

const RoomSchema = new Schema<IRoom>({
  number:     { type: String, required: true, trim: true },
  department: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
  floor:      { type: String, trim: true },
  type:       { type: String, enum: ['standard', 'private', 'icu', 'maternity', 'observation'], default: 'standard' },
  status:     { type: String, enum: ['available', 'partial', 'full', 'maintenance', 'reserved'], default: 'available' },
  beds:       { type: [BedSchema], default: [{ number: 'A', status: 'available' }] },
  dailyRate:  { type: Number, default: 0, min: 0 },
  notes:      { type: String, trim: true },
}, { timestamps: true });

RoomSchema.index({ department: 1, status: 1 });
RoomSchema.index({ number: 1, department: 1 }, { unique: true });

export const Room = mongoose.model<IRoom>('Room', RoomSchema);
