import mongoose, { Document, Schema } from 'mongoose';

export type NotifType =
  | 'emergency_new'
  | 'admission_new'
  | 'admission_request'
  | 'lab_result'
  | 'appointment_new'
  | 'appointment_cancelled'
  | 'invoice_sent'
  | 'invoice_paid'
  | 'stock_low'
  | 'stock_expiring'
  | 'transmission_urgent'
  | 'leave_requested'
  | 'leave_approved'
  | 'leave_rejected'
  | 'leave_conflict'
  | 'imaging_new'
  | 'imaging_done'
  | 'imaging_report'
  | 'incident_new'
  | 'incident_closed'
  | 'death_declared'
  | 'info';

export interface INotification extends Document {
  recipient:   mongoose.Types.ObjectId;
  type:        NotifType;
  title:       string;
  message:     string;
  link?:       string;
  read:        boolean;
  createdAt:   Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    recipient: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type:      { type: String, required: true },
    title:     { type: String, required: true },
    message:   { type: String, required: true },
    link:      { type: String },
    read:      { type: Boolean, default: false },
  },
  { timestamps: true },
);

NotificationSchema.index({ recipient: 1, read: 1, createdAt: -1 });

export const Notification = mongoose.model<INotification>('Notification', NotificationSchema);
