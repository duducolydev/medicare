import { api } from './api';

export type EquipmentStatus   = 'operational' | 'maintenance' | 'broken' | 'retired';
export type EquipmentCategory = 'diagnostic' | 'therapeutic' | 'surgical' | 'laboratory' | 'it' | 'furniture' | 'vehicle' | 'other';
export type MaintenanceType   = 'preventive' | 'corrective' | 'calibration';

export interface MaintenanceRecord {
  _id:         string;
  date:        string;
  type:        MaintenanceType;
  description: string;
  cost?:       number;
  provider?:   string;
  nextDueDate?: string;
  performedBy: { _id: string; firstName: string; lastName: string };
}

export interface Equipment {
  _id:                string;
  equipmentNumber:    string;
  name:               string;
  category:           EquipmentCategory;
  brand?:             string;
  modelName?:         string;
  serialNumber?:      string;
  status:             EquipmentStatus;
  location:           string;
  purchaseDate?:      string;
  purchasePrice?:     number;
  warrantyExpiry?:    string;
  lastMaintenanceAt?: string;
  nextMaintenanceAt?: string;
  maintenanceHistory: MaintenanceRecord[];
  notes?:             string;
  isActive:           boolean;
  createdAt:          string;
}

export interface EquipmentStats {
  total:        number;
  operational:  number;
  maintenance:  number;
  broken:       number;
  retired:      number;
  dueSoon:      number;
  byCategory:   Record<string, number>;
}

export async function getEquipments(params?: {
  status?: string; category?: string; search?: string; includeRetired?: boolean;
}): Promise<{ equipments: Equipment[] }> {
  const { data } = await api.get('/equipment', { params });
  return data;
}

export async function createEquipment(body: {
  name: string; category: EquipmentCategory; status: EquipmentStatus; location: string;
  brand?: string; modelName?: string; serialNumber?: string;
  purchaseDate?: string; purchasePrice?: number; warrantyExpiry?: string;
  nextMaintenanceAt?: string; notes?: string;
}): Promise<Equipment> {
  const { data } = await api.post<{ equipment: Equipment }>('/equipment', body);
  return data.equipment;
}

export async function updateEquipment(id: string, body: Partial<{
  name: string; category: EquipmentCategory; status: EquipmentStatus; location: string;
  brand: string; modelName: string; serialNumber: string;
  purchaseDate: string; purchasePrice: number; warrantyExpiry: string;
  nextMaintenanceAt: string; notes: string; isActive: boolean;
}>): Promise<Equipment> {
  const { data } = await api.patch<{ equipment: Equipment }>(`/equipment/${id}`, body);
  return data.equipment;
}

export async function addMaintenance(id: string, body: {
  type: MaintenanceType; description: string; cost?: number; provider?: string; nextDueDate?: string;
}): Promise<Equipment> {
  const { data } = await api.post<{ equipment: Equipment }>(`/equipment/${id}/maintenance`, body);
  return data.equipment;
}

export async function deleteEquipment(id: string): Promise<void> {
  await api.delete(`/equipment/${id}`);
}

export async function getStats(): Promise<EquipmentStats> {
  const { data } = await api.get<EquipmentStats>('/equipment/stats');
  return data;
}
