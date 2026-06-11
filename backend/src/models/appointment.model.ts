import mongoose, { Document, Schema } from 'mongoose';

export type AppointmentStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'no-show';
export type AppointmentType = 'in-person' | 'teleconsultation';
export type PaymentStatus = 'pending' | 'paid' | 'reimbursed' | 'failed';
export type PaymentMethod = 'cash' | 'orange-money' | 'wave' | 'insurance' | 'card';

export interface IAppointment extends Document {
  patient: mongoose.Types.ObjectId;
  doctor: mongoose.Types.ObjectId;
  department: mongoose.Types.ObjectId;
  date: Date;
  startTime: string;
  endTime: string;
  type: AppointmentType;
  status: AppointmentStatus;
  motif: string;
  notes?: string;
  teleconsultLink?: string;
  fee: number;
  paymentStatus: PaymentStatus;
  paymentMethod?: PaymentMethod;
  cancelledBy?: 'patient' | 'doctor' | 'admin';
  cancelledReason?: string;
  reminderSent?: boolean;
}

const appointmentSchema = new Schema<IAppointment>(
  {
    patient: { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
    doctor: { type: Schema.Types.ObjectId, ref: 'Doctor', required: true },
    department: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
    date: { type: Date, required: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    type: { type: String, enum: ['in-person', 'teleconsultation'], default: 'in-person' },
    status: { type: String, enum: ['pending', 'confirmed', 'completed', 'cancelled', 'no-show'], default: 'pending' },
    motif: { type: String, required: true },
    notes: String,
    teleconsultLink: String,
    fee: { type: Number, required: true },
    paymentStatus: { type: String, enum: ['pending', 'paid', 'reimbursed', 'failed'], default: 'pending' },
    paymentMethod: { type: String, enum: ['cash', 'orange-money', 'wave', 'insurance', 'card'] },
    cancelledBy: { type: String, enum: ['patient', 'doctor', 'admin'] },
    cancelledReason: String,
    reminderSent: { type: Boolean, default: false },
  },
  { timestamps: true }
);

appointmentSchema.index({ patient: 1, date: -1 });
appointmentSchema.index({ doctor: 1, date: 1 });
appointmentSchema.index({ date: 1, status: 1 });

export const Appointment = mongoose.model<IAppointment>('Appointment', appointmentSchema);
