import { api } from './api';

// ── Types ─────────────────────────────────────────────────────────────────────

export type IncidentType     = 'ei' | 'eig' | 'epr' | 'near-miss' | 'autre';
export type IncidentCategory =
  | 'chute' | 'medicament' | 'infection' | 'materiel'
  | 'identification' | 'communication' | 'procedure' | 'autre';
export type IncidentSeverity = 'mineure' | 'moderee' | 'majeure' | 'critique' | 'sentinelle';
export type IncidentStatus   = 'declared' | 'under-analysis' | 'action-plan' | 'closed' | 'cancelled';
export type ActionStatus     = 'pending' | 'in-progress' | 'completed';

export interface IncidentAction {
  _id:          string;
  description:  string;
  responsible:  { _id: string; firstName: string; lastName: string } | string;
  dueDate:      string;
  completedAt?: string;
  status:       ActionStatus;
}

export interface Incident {
  _id:            string;
  incidentNumber: string;
  title:          string;
  type:           IncidentType;
  category:       IncidentCategory;
  categoryOther?: string;
  severity:       IncidentSeverity;
  status:         IncidentStatus;
  description:    string;
  location:       string;
  occurredAt:     string;
  patient?: {
    _id:       string;
    patientId?: string;
    user:      { firstName: string; lastName: string };
  };
  declaredBy:    { _id: string; firstName: string; lastName: string; role?: string };
  assignedTo?:   { _id: string; firstName: string; lastName: string } | string;
  actions:       IncidentAction[];
  analysisNotes?: string;
  closedAt?:     string;
  closedBy?:     { _id: string; firstName: string; lastName: string } | string;
  closureNotes?: string;
  isAnonymous:   boolean;
  createdAt:     string;
  updatedAt:     string;
}

export interface IncidentStats {
  total:        number;
  declared:     number;
  underAnalysis:number;
  actionPlan:   number;
  closed:       number;
  cancelled:    number;
  last30:       number;
  bySeverity:   Record<string, number>;
  byCategory:   Record<string, number>;
  byType:       Record<string, number>;
}

// ── API ───────────────────────────────────────────────────────────────────────

export async function getIncidents(params?: {
  status?: string; category?: string; severity?: string; type?: string;
  dateFrom?: string; dateTo?: string; page?: number; limit?: number;
}): Promise<{ incidents: Incident[]; total: number; page: number; totalPages: number }> {
  const { data } = await api.get('/quality', { params });
  return data;
}

export async function createIncident(body: {
  title:         string;
  type:          IncidentType;
  category:      IncidentCategory;
  categoryOther?: string;
  severity:      IncidentSeverity;
  description:  string;
  location:     string;
  occurredAt:   string;
  patientId?:   string;
  isAnonymous?: boolean;
}): Promise<Incident> {
  const { data } = await api.post<{ incident: Incident }>('/quality', body);
  return data.incident;
}

export async function updateIncident(id: string, body: {
  status?:        IncidentStatus;
  assignedTo?:    string;
  analysisNotes?: string;
  closureNotes?:  string;
}): Promise<Incident> {
  const { data } = await api.patch<{ incident: Incident }>(`/quality/${id}`, body);
  return data.incident;
}

export async function addAction(incidentId: string, body: {
  description: string;
  responsible: string;
  dueDate:     string;
}): Promise<Incident> {
  const { data } = await api.post<{ incident: Incident }>(`/quality/${incidentId}/actions`, body);
  return data.incident;
}

export async function updateAction(incidentId: string, actionId: string, body: {
  status?: ActionStatus;
  description?: string;
  dueDate?: string;
}): Promise<Incident> {
  const { data } = await api.patch<{ incident: Incident }>(`/quality/${incidentId}/actions/${actionId}`, body);
  return data.incident;
}

export async function deleteAction(incidentId: string, actionId: string): Promise<Incident> {
  const { data } = await api.delete<{ incident: Incident }>(`/quality/${incidentId}/actions/${actionId}`);
  return data.incident;
}

export async function getStats(): Promise<IncidentStats> {
  const { data } = await api.get<IncidentStats>('/quality/stats');
  return data;
}
