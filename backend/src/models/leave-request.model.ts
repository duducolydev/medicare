import mongoose, { Document, Schema } from 'mongoose';

export type LeaveType   = 'conge_paye' | 'maladie' | 'sans_solde' | 'maternite_paternite' | 'formation' | 'autre';
export type LeaveStatus = 'en_attente' | 'approuve' | 'refuse' | 'annule';

export interface ILeaveRequest extends Document {
  staff:       mongoose.Types.ObjectId;
  staffRole:   'doctor' | 'staff';
  type:        LeaveType;
  startDate:   Date;
  endDate:     Date;
  days:        number;
  reason?:     string;
  status:      LeaveStatus;
  requestedBy: mongoose.Types.ObjectId;
  reviewedBy?: mongoose.Types.ObjectId;
  reviewedAt?: Date;
  reviewNote?: string;
}

const LeaveRequestSchema = new Schema<ILeaveRequest>({
  staff:       { type: Schema.Types.ObjectId, ref: 'User', required: true },
  staffRole:   { type: String, enum: ['doctor', 'staff'], required: true },
  type:        { type: String, enum: ['conge_paye', 'maladie', 'sans_solde', 'maternite_paternite', 'formation', 'autre'], required: true },
  startDate:   { type: Date, required: true },
  endDate:     { type: Date, required: true },
  days:        { type: Number, required: true, min: 1 },
  reason:      { type: String, trim: true },
  status:      { type: String, enum: ['en_attente', 'approuve', 'refuse', 'annule'], default: 'en_attente' },
  requestedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  reviewedBy:  { type: Schema.Types.ObjectId, ref: 'User' },
  reviewedAt:  Date,
  reviewNote:  { type: String, trim: true },
}, { timestamps: true });

LeaveRequestSchema.index({ staff: 1, startDate: 1 });
LeaveRequestSchema.index({ status: 1, startDate: 1 });

export const LeaveRequest = mongoose.model<ILeaveRequest>('LeaveRequest', LeaveRequestSchema);
