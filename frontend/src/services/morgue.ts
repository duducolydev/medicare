import { api } from './api';

export type BodyStatus        = 'admitted' | 'released' | 'transferred';
export type DeathCircumstance = 'natural' | 'accidental' | 'undetermined' | 'judicial';

export interface MorgueBody {
  _id:                    string;
  bodyNumber:             string;
  lastName:               string;
  firstName:              string;
  gender:                 'M' | 'F' | 'unknown';
  dateOfBirth?:           string;
  dateOfDeath:            string;
  circumstance:           DeathCircumstance;
  causeOfDeath?:          string;
  slot:                   string;
  status:                 BodyStatus;
  patient?:               { _id: string; patientId?: string; user: { firstName: string; lastName: string } };
  emergency?:             { _id: string; motif?: string; arrivalTime?: string; diagnosisRetenu?: string; triageLevel?: number };
  admittedAt:             string;
  admittedBy:             { _id: string; firstName: string; lastName: string };
  doctorDeclarant?:       { _id: string; firstName: string; lastName: string };
  deathCertificateNumber?: string;
  releasedAt?:            string;
  releasedTo?:            string;
  releasedBy?:            { _id: string; firstName: string; lastName: string } | string;
  transferredTo?:         string;
  notes?:                 string;
  createdAt:              string;
}

export interface MorgueStats {
  total:        number;
  admitted:     number;
  released:     number;
  transferred:  number;
  thisMonth:    number;
  byCircumstance: Record<string, number>;
}

export async function getBodies(params?: {
  status?: string; search?: string; page?: number; limit?: number;
}): Promise<{ bodies: MorgueBody[]; total: number; page: number; totalPages: number }> {
  const { data } = await api.get('/morgue', { params });
  return data;
}

export interface AdmitBodyPayload {
  lastName: string; firstName: string; gender: string;
  dateOfBirth?: string; dateOfDeath: string;
  circumstance: DeathCircumstance; causeOfDeath?: string;
  slot: string;
  /** Dossier patient à rattacher : il sera marqué décédé. */
  patientId?: string;
  /** Passage aux urgences à l'origine du décès. */
  emergencyId?: string;
  doctorDeclarantId?: string; deathCertificateNumber?: string; notes?: string;
}

export async function admitBody(body: AdmitBodyPayload): Promise<MorgueBody> {
  const { data } = await api.post<{ body: MorgueBody; cancelledAppointments?: number }>('/morgue', body);
  return data.body;
}

/** Décès prononcés aux urgences et pas encore enregistrés à la morgue. */
export interface PendingDeath {
  _id:              string;
  patientName:      string;
  patientAge?:      number;
  patientGender?:   'M' | 'F';
  motif:            string;
  arrivalTime:      string;
  dischargedAt?:    string;
  diagnosisRetenu?: string;
  linkedPatient?:   { _id: string; patientId?: string; dateOfBirth?: string; gender?: string; user: { firstName: string; lastName: string } };
  assignedDoctor?:  { _id: string; user: { firstName: string; lastName: string } };
}

export async function getPendingDeaths(days?: number): Promise<PendingDeath[]> {
  const { data } = await api.get<{ pendingDeaths: PendingDeath[] }>('/morgue/pending-deaths', { params: days ? { days } : undefined });
  return data.pendingDeaths;
}

export async function updateBody(id: string, body: Partial<{
  lastName: string; firstName: string; gender: string;
  dateOfBirth: string; dateOfDeath: string; circumstance: DeathCircumstance;
  causeOfDeath: string; slot: string; doctorDeclarant: string;
  deathCertificateNumber: string; notes: string;
}>): Promise<MorgueBody> {
  const { data } = await api.patch<{ body: MorgueBody }>(`/morgue/${id}`, body);
  return data.body;
}

export async function releaseBody(id: string, releasedTo: string): Promise<MorgueBody> {
  const { data } = await api.post<{ body: MorgueBody }>(`/morgue/${id}/release`, { releasedTo });
  return data.body;
}

export async function transferBody(id: string, transferredTo: string): Promise<MorgueBody> {
  const { data } = await api.post<{ body: MorgueBody }>(`/morgue/${id}/transfer`, { transferredTo });
  return data.body;
}

export async function getStats(): Promise<MorgueStats> {
  const { data } = await api.get<MorgueStats>('/morgue/stats');
  return data;
}
