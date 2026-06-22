import { api } from './api';
import type { Admission } from './hospitalisation';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface VitalSign {
  _id:               string;
  admission:         string;
  recordedAt:        string;
  bloodPressure?:    string;
  heartRate?:        number;
  temperature?:      number;
  oxygenSaturation?: number;
  respiratoryRate?:  number;
  bloodGlucose?:     number;
  painLevel?:        number;
  notes?:            string;
  recordedBy:        { _id: string; firstName: string; lastName: string; role: string };
}

export type CareTaskType   = 'medicament' | 'pansement' | 'perfusion' | 'injection' | 'hygiene' | 'mobilisation' | 'alimentation' | 'autre';
export type CareTaskStatus = 'planifie' | 'fait' | 'manque' | 'annule';

export interface CareTask {
  _id:          string;
  admission:    Admission;
  type:         CareTaskType;
  label:        string;
  scheduledAt:  string;
  status:       CareTaskStatus;
  completedAt?: string;
  completedBy?: { _id: string; firstName: string; lastName: string; role: string };
  notes?:       string;
  createdBy:    { _id: string; firstName: string; lastName: string; role: string };
}

export type TransmissionPriority = 'normale' | 'urgente';

export interface Transmission {
  _id:        string;
  department: { _id: string; name: string; code: string; icon: string };
  admission?: { _id: string; patient: { _id: string; user: { firstName: string; lastName: string; avatar?: string } } };
  content:    string;
  priority:   TransmissionPriority;
  author:     { _id: string; firstName: string; lastName: string; role: string };
  createdAt:  string;
}

export interface NursingStats {
  activePatients:      number;
  tasksToday:           number;
  tasksOverdue:         number;
  transmissionsUrgent: number;
}

export interface NursingPatient {
  admission:    Admission;
  lastVitals:   VitalSign | null;
  pendingTasks: number;
  overdueTasks: number;
}

// ── Tableau de bord & patients ───────────────────────────────────────────────

export const getNursingStats = () =>
  api.get('/nursing/stats').then(r => r.data as NursingStats);

export const getActiveAdmissionsForNursing = (params?: { search?: string }) =>
  api.get('/nursing/admissions', { params }).then(r => r.data as { patients: NursingPatient[] });

// ── Constantes ────────────────────────────────────────────────────────────────

export const getVitalSigns = (admissionId: string) =>
  api.get(`/nursing/admissions/${admissionId}/vitals`).then(r => r.data as { vitals: VitalSign[] });

export const createVitalSign = (admissionId: string, data: Partial<VitalSign>) =>
  api.post(`/nursing/admissions/${admissionId}/vitals`, data).then(r => r.data as { vital: VitalSign });

// ── Soins / tâches ────────────────────────────────────────────────────────────

export const getCareTasks = (params?: { admission?: string; status?: string; dateFrom?: string; dateTo?: string; department?: string }) =>
  api.get('/nursing/tasks', { params }).then(r => r.data as { tasks: CareTask[] });

export const getCareTasksForAdmission = (admissionId: string) =>
  api.get(`/nursing/admissions/${admissionId}/tasks`).then(r => r.data as { tasks: CareTask[] });

export const createCareTask = (admissionId: string, data: { type: CareTaskType; label: string; scheduledAt: string; notes?: string }) =>
  api.post(`/nursing/admissions/${admissionId}/tasks`, data).then(r => r.data as { task: CareTask });

export const updateCareTask = (id: string, data: Partial<{ type: CareTaskType; label: string; scheduledAt: string; status: CareTaskStatus; notes: string }>) =>
  api.patch(`/nursing/tasks/${id}`, data).then(r => r.data as { task: CareTask });

export const deleteCareTask = (id: string) =>
  api.delete(`/nursing/tasks/${id}`).then(r => r.data);

// ── Transmissions ─────────────────────────────────────────────────────────────

export const getTransmissions = (params?: { department?: string; admission?: string; priority?: string; dateFrom?: string; dateTo?: string; page?: number; limit?: number }) =>
  api.get('/nursing/transmissions', { params }).then(r => r.data as { transmissions: Transmission[]; total: number; page: number; totalPages: number });

export const createTransmission = (data: { department: string; admission?: string; content: string; priority?: TransmissionPriority }) =>
  api.post('/nursing/transmissions', data).then(r => r.data as { transmission: Transmission });

export const deleteTransmission = (id: string) =>
  api.delete(`/nursing/transmissions/${id}`).then(r => r.data);
