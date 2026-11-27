import { api } from './api';
import type { Patient, MedicalRecord, Appointment, PatientDocument } from '../types';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface CreatePatientPayload {
  email:             string;
  firstName:         string;
  lastName:          string;
  phone?:            string;
  dateOfBirth:       string;
  gender:            'M' | 'F' | 'other';
  bloodGroup?:       string;
  allergies?:        string[];
  chronicConditions?: string[];
  doctors?:          string[];
  notes?:            string;
  insurance?:        { provider: string; memberId: string; coverage: number; expiryDate?: string; insurer?: string };
  address?:          { street?: string; city: string; region?: string; country: string };
  emergencyContact?: { name: string; phone: string; relationship: string };
  isVip?:            boolean;
}

export interface PatientsListParams {
  page?:       number;
  limit?:      number;
  search?:     string;
  gender?:     string;
  bloodGroup?: string;
  isVip?:      boolean;
  myPatients?: boolean;
}

export interface PatientsListResponse {
  patients:    Patient[];
  total:       number;
  page:        number;
  totalPages:  number;
}

// ── API admin ─────────────────────────────────────────────────────────────────

export const adminGetAllPatients = (params: PatientsListParams = {}): Promise<PatientsListResponse> => {
  const q = new URLSearchParams();
  if (params.page)       q.set('page',       String(params.page));
  if (params.limit)      q.set('limit',      String(params.limit));
  if (params.search)     q.set('search',     params.search);
  if (params.gender)     q.set('gender',     params.gender);
  if (params.bloodGroup) q.set('bloodGroup', params.bloodGroup);
  if (params.isVip      !== undefined) q.set('isVip',      String(params.isVip));
  if (params.myPatients !== undefined) q.set('myPatients', String(params.myPatients));
  return api.get(`/patients?${q.toString()}`).then(r => r.data);
};

export const adminGetPatient = (id: string): Promise<{ patient: Patient }> =>
  api.get(`/patients/${id}`).then(r => r.data);

export const adminCreatePatient = (payload: CreatePatientPayload): Promise<{ patient: Patient; tempPassword: string }> =>
  api.post('/patients', payload).then(r => r.data);

export const adminUpdatePatient = (id: string, payload: Partial<CreatePatientPayload>): Promise<{ patient: Patient }> =>
  api.patch(`/patients/${id}`, payload).then(r => r.data);

export const adminDeletePatient = (id: string): Promise<{ message: string }> =>
  api.delete(`/patients/${id}`).then(r => r.data);

export const adminReactivatePatient = (id: string): Promise<{ message: string }> =>
  api.patch(`/patients/${id}/reactivate`).then(r => r.data);

export const adminResendWelcomeEmail = (id: string): Promise<{ message: string }> =>
  api.post(`/patients/${id}/resend-email`).then(r => r.data);

export const adminUploadPatientAvatar = (patientId: string, file: File): Promise<{ avatar: string }> => {
  const form = new FormData();
  form.append('avatar', file);
  return api.post(`/patients/${patientId}/avatar`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }).then(r => r.data);
};

// ── Dossier médical ───────────────────────────────────────────────────────────

export interface RecordsListResponse {
  records:    MedicalRecord[];
  total:      number;
  page:       number;
  totalPages: number;
}

export const getPatientRecords = (patientId: string, page = 1, limit = 20): Promise<RecordsListResponse> =>
  api.get(`/patients/${patientId}/records?page=${page}&limit=${limit}`).then(r => r.data);

export interface CreateRecordPayload {
  doctor?:        string;
  date?:          string;
  type:           string;
  vitals?:        {
    bloodPressure?: string; heartRate?: number; weight?: number;
    height?: number; temperature?: number; oxygenSaturation?: number; bloodGlucose?: number;
  };
  chiefComplaint?: string;
  diagnosis?:      string;
  treatment?:      string;
  notes?:          string;
  prescriptions?:  { medication: string; dosage: string; frequency: string; duration: string; instructions?: string }[];
  followUpDate?:   string;
  isConfidential?: boolean;
}

export const createPatientRecord = (patientId: string, payload: CreateRecordPayload): Promise<{ record: MedicalRecord }> =>
  api.post(`/patients/${patientId}/records`, payload).then(r => r.data);

export const updatePatientRecord = (patientId: string, recordId: string, payload: Partial<CreateRecordPayload>): Promise<{ record: MedicalRecord }> =>
  api.patch(`/patients/${patientId}/records/${recordId}`, payload).then(r => r.data);

export const deletePatientRecord = (patientId: string, recordId: string): Promise<{ message: string }> =>
  api.delete(`/patients/${patientId}/records/${recordId}`).then(r => r.data);

// ── Rendez-vous d'un patient ──────────────────────────────────────────────────

export const getPatientAppointments = (patientId: string, limit = 30): Promise<{ appointments: Appointment[] }> =>
  api.get(`/appointments?patient=${patientId}&limit=${limit}`).then(r => r.data);

// ── Documents patient ─────────────────────────────────────────────────────────

export const getPatientDocuments = (patientId: string): Promise<{ documents: PatientDocument[] }> =>
  api.get(`/documents/patient/${patientId}`).then(r => r.data);

export const uploadPatientDocument = (
  patientId: string,
  file: File,
  meta: { type: string; title: string; description?: string }
): Promise<{ document: PatientDocument }> => {
  const form = new FormData();
  form.append('file', file);
  form.append('type',  meta.type);
  form.append('title', meta.title);
  if (meta.description) form.append('description', meta.description);
  return api.post(`/documents/patient/${patientId}/upload`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }).then(r => r.data);
};

export const deletePatientDocument = (docId: string): Promise<{ message: string }> =>
  api.delete(`/documents/${docId}`).then(r => r.data);

export const downloadDocumentFile = async (doc: { _id: string; originalName: string; mimeType: string }): Promise<void> => {
  const response = await api.get(`/documents/${doc._id}/download`, { responseType: 'blob' });
  const url  = window.URL.createObjectURL(new Blob([response.data], { type: doc.mimeType }));
  const link = document.createElement('a');
  link.href  = url;
  link.setAttribute('download', doc.originalName);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};

export interface OrdonnancePayload {
  patientId: string;
  type: 'ordonnance';
  title: string;
  data: {
    medications: { name: string; dosage: string; duration: string; instructions: string }[];
    notes?: string;
    consultationId?: string;
  };
}

export interface AnalysesPayload {
  patientId: string;
  type: 'analyse';
  title: string;
  data: {
    tests: { name: string; code?: string }[];
    clinicalReason?: string;
    urgency: 'normal' | 'urgent' | 'stat';
    notes?: string;
    consultationId?: string;
  };
}

export const generateDocument = (
  payload: OrdonnancePayload | AnalysesPayload
): Promise<{ document: PatientDocument }> =>
  api.post('/documents/generate', payload).then(r => r.data);
