import mongoose, { Document, Schema } from 'mongoose';

export type ShiftType = 'garde' | 'consultation' | 'astreinte' | 'repos';

export interface IShift extends Document {
  staff:       mongoose.Types.ObjectId;
  staffRole:   'doctor' | 'staff';
  department?: mongoose.Types.ObjectId;
  date:        Date;
  startTime:   string;
  endTime:     string;
  type:        ShiftType;
  notes?:      string;
  createdBy:   mongoose.Types.ObjectId;
}

const shiftSchema = new Schema<IShift>(
  {
    staff:      { type: Schema.Types.ObjectId, ref: 'User', required: true },
    staffRole:  { type: String, enum: ['doctor', 'staff'], required: true },
    department: { type: Schema.Types.ObjectId, ref: 'Department' },
    date:       { type: Date, required: true },
    startTime:  { type: String, required: true },
    endTime:    { type: String, required: true },
    type:       { type: String, enum: ['garde', 'consultation', 'astreinte', 'repos'], required: true },
    notes:      { type: String, trim: true },
    createdBy:  { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

shiftSchema.index({ staff: 1, date: 1 });
shiftSchema.index({ department: 1, date: 1 });
shiftSchema.index({ date: 1 });

export const Shift = mongoose.model<IShift>('Shift', shiftSchema);
