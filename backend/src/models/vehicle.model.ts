import { Schema, model, Document, Types } from 'mongoose';

export type VehicleType   = 'ambulance' | 'transfer' | 'utility';
export type VehicleStatus = 'available' | 'in_use' | 'maintenance' | 'out_of_service';

export interface IVehicle extends Document {
  vehicleNumber:    string;
  name:             string;
  type:             VehicleType;
  licensePlate:     string;
  brand?:           string;
  vehicleModel?:    string;
  year?:            number;
  capacity:         number;
  status:           VehicleStatus;
  lastMaintenance?: Date;
  nextMaintenance?: Date;
  notes?:           string;
  createdBy:        Types.ObjectId;
}

const schema = new Schema<IVehicle>({
  vehicleNumber:   { type: String, required: true, unique: true },
  name:            { type: String, required: true, trim: true },
  type:            { type: String, enum: ['ambulance','transfer','utility'], required: true },
  licensePlate:    { type: String, required: true, trim: true, uppercase: true },
  brand:           { type: String, trim: true },
  vehicleModel:    { type: String, trim: true },
  year:            { type: Number },
  capacity:        { type: Number, required: true, min: 1, default: 2 },
  status:          { type: String, enum: ['available','in_use','maintenance','out_of_service'], default: 'available' },
  lastMaintenance: { type: Date },
  nextMaintenance: { type: Date },
  notes:           { type: String, trim: true },
  createdBy:       { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

export const Vehicle = model<IVehicle>('Vehicle', schema);
