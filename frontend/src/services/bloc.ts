import { api } from './api';

export type InterventionStatus   = 'scheduled' | 'in-progress' | 'completed' | 'cancelled' | 'postponed';
export type InterventionPriority = 'elective' | 'urgent' | 'emergency';
export type AnesthesiaType       = 'general' | 'local' | 'spinal' | 'epidural' | 'none';
export type ORStatus             = 'available' | 'maintenance' | 'reserved';

export interface OperatingRoom {
  _id:        string;
  name:       string;
  code:       string;
  specialty?: string;
  equipment?: string;
  floor?:     string;
  notes?:     string;
  status:     ORStatus;
  isActive:   boolean;
}

export interface BlocIntervention {
  _id:                string;
  interventionNumber: string;
  patient:            { _id: string; patientId: string; user: { firstName: string; lastName: string } };
  surgeon:            { _id: string; specialty: string; user: { firstName: string; lastName: string } };
  anesthesiologist?:  { _id: string; specialty: string; user: { firstName: string; lastName: string } };
  room:               { _id: string; name: string; code: string; specialty?: string; status: ORStatus };
  scheduledAt:        string;
  estimatedDuration:  number;
  fee:                number;
  interventionType:   string;
  status:             InterventionStatus;
  priority:           InterventionPriority;
  anesthesiaType:     AnesthesiaType;
  preOpNotes?:        string;
  postOpNotes?:       string;
  complications?:     string;
  actualStartAt?:     string;
  actualEndAt?:       string;
  createdBy:          { _id: string; firstName: string; lastName: string };
  createdAt:          string;
}

export interface BlocStats {
  scheduled:      number;
  inProgress:     number;
  todayTotal:     number;
  completedMonth: number;
  emergency:      number;
}

// ── Salles ────────────────────────────────────────────────────────────────────

export async function getRooms(): Promise<{ rooms: OperatingRoom[] }> {
  const { data } = await api.get('/bloc/rooms');
  return data;
}

export async function createRoom(body: {
  name: string; code?: string; specialty?: string; equipment?: string;
  floor?: string; notes?: string; status?: ORStatus;
}): Promise<OperatingRoom> {
  const { data } = await api.post<{ room: OperatingRoom }>('/bloc/rooms', body);
  return data.room;
}

export async function deleteRoom(id: string): Promise<void> {
  await api.delete(`/bloc/rooms/${id}`);
}

export async function updateRoom(id: string, body: Partial<{
  name: string; code: string; specialty: string; equipment: string;
  floor: string; notes: string; status: ORStatus; isActive: boolean;
}>): Promise<OperatingRoom> {
  const { data } = await api.patch<{ room: OperatingRoom }>(`/bloc/rooms/${id}`, body);
  return data.room;
}

// ── Interventions ─────────────────────────────────────────────────────────────

export async function getInterventions(params?: {
  status?: string; room?: string; priority?: string; patient?: string;
}): Promise<{ interventions: BlocIntervention[] }> {
  const { data } = await api.get('/bloc', { params });
  return data;
}

export async function createIntervention(body: {
  patient: string; surgeon: string; anesthesiologist?: string;
  interventionType: string; room: string; scheduledAt: string;
  estimatedDuration: number; priority: InterventionPriority;
  anesthesiaType: AnesthesiaType; preOpNotes?: string; fee?: number;
}): Promise<BlocIntervention> {
  const { data } = await api.post<{ intervention: BlocIntervention }>('/bloc', body);
  return data.intervention;
}

export async function updateIntervention(id: string, body: Partial<{
  status: InterventionStatus; postOpNotes: string; complications: string;
  actualStartAt: string; actualEndAt: string;
  interventionType: string; room: string; scheduledAt: string;
  estimatedDuration: number; priority: InterventionPriority;
  anesthesiaType: AnesthesiaType; preOpNotes: string;
  surgeon: string; anesthesiologist: string; fee: number;
}>): Promise<BlocIntervention> {
  const { data } = await api.patch<{ intervention: BlocIntervention }>(`/bloc/${id}`, body);
  return data.intervention;
}

export async function getStats(): Promise<BlocStats> {
  const { data } = await api.get<BlocStats>('/bloc/stats');
  return data;
}
