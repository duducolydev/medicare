import mongoose, { Document, Schema } from 'mongoose';

export type TransmissionPriority = 'normale' | 'urgente';

export interface ITransmission extends Document {
  department: mongoose.Types.ObjectId;
  admission?: mongoose.Types.ObjectId;
  content:    string;
  priority:   TransmissionPriority;
  author:     mongoose.Types.ObjectId;
}

const TransmissionSchema = new Schema<ITransmission>({
  department: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
  admission:  { type: Schema.Types.ObjectId, ref: 'Admission' },
  content:    { type: String, required: true, trim: true },
  priority:   { type: String, enum: ['normale', 'urgente'], default: 'normale' },
  author:     { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

TransmissionSchema.index({ department: 1, createdAt: -1 });
TransmissionSchema.index({ admission: 1, createdAt: -1 });

export const Transmission = mongoose.model<ITransmission>('Transmission', TransmissionSchema);
