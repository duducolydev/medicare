import mongoose, { Document, Schema } from 'mongoose';

export interface IVitalSign extends Document {
  admission:        mongoose.Types.ObjectId;
  recordedAt:        Date;
  bloodPressure?:    string;
  heartRate?:        number;
  temperature?:      number;
  oxygenSaturation?: number;
  respiratoryRate?:  number;
  bloodGlucose?:     number;
  painLevel?:        number;
  notes?:            string;
  recordedBy:        mongoose.Types.ObjectId;
}

const VitalSignSchema = new Schema<IVitalSign>({
  admission:        { type: Schema.Types.ObjectId, ref: 'Admission', required: true },
  recordedAt:        { type: Date, default: () => new Date() },
  bloodPressure:     { type: String, trim: true },
  heartRate:         { type: Number, min: 0 },
  temperature:       { type: Number, min: 0 },
  oxygenSaturation:  { type: Number, min: 0, max: 100 },
  respiratoryRate:   { type: Number, min: 0 },
  bloodGlucose:      { type: Number, min: 0 },
  painLevel:         { type: Number, min: 0, max: 10 },
  notes:             { type: String, trim: true },
  recordedBy:        { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

VitalSignSchema.index({ admission: 1, recordedAt: -1 });

export const VitalSign = mongoose.model<IVitalSign>('VitalSign', VitalSignSchema);
