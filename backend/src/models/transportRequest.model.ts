import { Schema, model, Document, Types } from 'mongoose';

export type TransportPriority = 'urgent' | 'normal' | 'scheduled';
export type TransportType     = 'patient_transfer' | 'pickup' | 'internal' | 'other';
export type TransportStatus   = 'pending' | 'assigned' | 'in_progress' | 'completed' | 'cancelled';

export interface ITransportRequest extends Document {
  requestNumber:       string;
  patient?:            Types.ObjectId;
  requestedBy:         Types.ObjectId;
  priority:            TransportPriority;
  type:                TransportType;
  origin:              string;
  destination:         string;
  scheduledDate:       Date;
  driver?:             Types.ObjectId;
  vehicle?:            Types.ObjectId;
  status:              TransportStatus;
  departureTime?:      Date;
  arrivalTime?:        Date;
  notes?:              string;
  cancellationReason?: string;
  createdBy:           Types.ObjectId;
}

const schema = new Schema<ITransportRequest>({
  requestNumber:      { type: String, required: true, unique: true },
  patient:            { type: Schema.Types.ObjectId, ref: 'Patient' },
  requestedBy:        { type: Schema.Types.ObjectId, ref: 'User', required: true },
  priority:           { type: String, enum: ['urgent','normal','scheduled'], required: true },
  type:               { type: String, enum: ['patient_transfer','pickup','internal','other'], required: true },
  origin:             { type: String, required: true, trim: true },
  destination:        { type: String, required: true, trim: true },
  scheduledDate:      { type: Date, required: true },
  driver:             { type: Schema.Types.ObjectId, ref: 'User' },
  vehicle:            { type: Schema.Types.ObjectId, ref: 'Vehicle' },
  status:             { type: String, enum: ['pending','assigned','in_progress','completed','cancelled'], default: 'pending' },
  departureTime:      { type: Date },
  arrivalTime:        { type: Date },
  notes:              { type: String, trim: true },
  cancellationReason: { type: String, trim: true },
  createdBy:          { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

schema.index({ scheduledDate: -1 });
schema.index({ status: 1 });

export const TransportRequest = model<ITransportRequest>('TransportRequest', schema);
