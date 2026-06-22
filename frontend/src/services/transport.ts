import { api } from './api';

export type VehicleType      = 'ambulance' | 'transfer' | 'utility';
export type VehicleStatus    = 'available' | 'in_use' | 'maintenance' | 'out_of_service';
export type TransportPriority = 'urgent' | 'normal' | 'scheduled';
export type TransportType    = 'patient_transfer' | 'pickup' | 'internal' | 'other';
export type TransportStatus  = 'pending' | 'assigned' | 'in_progress' | 'completed' | 'cancelled';

export interface Vehicle {
  _id:              string;
  vehicleNumber:    string;
  name:             string;
  type:             VehicleType;
  licensePlate:     string;
  brand?:           string;
  vehicleModel?:    string;
  year?:            number;
  capacity:         number;
  status:           VehicleStatus;
  lastMaintenance?: string;
  nextMaintenance?: string;
  notes?:           string;
  createdAt:        string;
}

export interface TransportRequest {
  _id:               string;
  requestNumber:     string;
  patient?:          { _id: string; patientNumber?: string; user: { firstName: string; lastName: string } };
  requestedBy:       { _id: string; firstName: string; lastName: string };
  priority:          TransportPriority;
  type:              TransportType;
  origin:            string;
  destination:       string;
  scheduledDate:     string;
  driver?:           { _id: string; firstName: string; lastName: string; phone?: string; position?: string };
  vehicle?:          { _id: string; vehicleNumber: string; name: string; type: VehicleType; licensePlate: string; status: VehicleStatus; capacity: number };
  status:            TransportStatus;
  departureTime?:    string;
  arrivalTime?:      string;
  notes?:            string;
  cancellationReason?: string;
  createdBy:         { _id: string; firstName: string; lastName: string };
  createdAt:         string;
}

export interface TransportStats {
  pending:           number;
  inProgress:        number;
  completedToday:    number;
  availableVehicles: number;
  totalVehicles:     number;
  activeDrivers:     number;
}

export interface Driver {
  _id:           string;
  firstName:     string;
  lastName:      string;
  phone?:        string;
  position?:     string;
  driverLicense?: { number: string; category: string; expiryDate: string };
}

export const VEHICLE_TYPE_LABEL: Record<VehicleType, string> = {
  ambulance: 'Ambulance', transfer: 'Transfert', utility: 'Utilitaire',
};
export const VEHICLE_STATUS_LABEL: Record<VehicleStatus, string> = {
  available: 'Disponible', in_use: 'En service', maintenance: 'Maintenance', out_of_service: 'Hors service',
};
export const PRIORITY_LABEL: Record<TransportPriority, string> = {
  urgent: 'Urgent', normal: 'Normal', scheduled: 'Planifié',
};
export const TRANSPORT_TYPE_LABEL: Record<TransportType, string> = {
  patient_transfer: 'Transfert patient', pickup: 'Prise en charge', internal: 'Interne', other: 'Autre',
};
export const STATUS_LABEL: Record<TransportStatus, string> = {
  pending: 'En attente', assigned: 'Assignée', in_progress: 'En route', completed: 'Terminée', cancelled: 'Annulée',
};

export async function getStats(): Promise<TransportStats> {
  const { data } = await api.get<TransportStats>('/transport/stats');
  return data;
}
export async function getRequests(params?: Record<string, string>): Promise<{ requests: TransportRequest[] }> {
  const { data } = await api.get('/transport/requests', { params });
  return data;
}
export async function createRequest(body: {
  priority: TransportPriority; type: TransportType; origin: string; destination: string;
  scheduledDate: string; patient?: string; notes?: string;
}): Promise<TransportRequest> {
  const { data } = await api.post<{ request: TransportRequest }>('/transport/requests', body);
  return data.request;
}
export async function updateRequest(id: string, body: Partial<{
  priority: TransportPriority; type: TransportType; origin: string; destination: string;
  scheduledDate: string; driver: string; vehicle: string; status: TransportStatus;
  notes: string; cancellationReason: string; departureTime: string; arrivalTime: string;
}>): Promise<TransportRequest> {
  const { data } = await api.patch<{ request: TransportRequest }>(`/transport/requests/${id}`, body);
  return data.request;
}
export async function deleteRequest(id: string): Promise<void> {
  await api.delete(`/transport/requests/${id}`);
}
export async function getVehicles(): Promise<{ vehicles: Vehicle[] }> {
  const { data } = await api.get('/transport/vehicles');
  return data;
}
export async function createVehicle(body: {
  name: string; type: VehicleType; licensePlate: string; capacity: number;
  brand?: string; vehicleModel?: string; year?: number; notes?: string;
}): Promise<Vehicle> {
  const { data } = await api.post<{ vehicle: Vehicle }>('/transport/vehicles', body);
  return data.vehicle;
}
export async function updateVehicle(id: string, body: Partial<{
  name: string; type: VehicleType; licensePlate: string; capacity: number;
  brand: string; vehicleModel: string; year: number; status: VehicleStatus;
  lastMaintenance: string; nextMaintenance: string; notes: string;
}>): Promise<Vehicle> {
  const { data } = await api.patch<{ vehicle: Vehicle }>(`/transport/vehicles/${id}`, body);
  return data.vehicle;
}
export async function deleteVehicle(id: string): Promise<void> {
  await api.delete(`/transport/vehicles/${id}`);
}
export async function getDrivers(): Promise<{ drivers: Driver[] }> {
  const { data } = await api.get('/transport/drivers');
  return data;
}
