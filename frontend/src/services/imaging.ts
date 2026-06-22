import { api } from './api';

// ── Types ─────────────────────────────────────────────────────────────────────

export type ImagingCategory =
  | 'radiologie' | 'scanner' | 'irm' | 'echographie'
  | 'mammographie' | 'scintigraphie' | 'autre';

export type ImagingUrgency    = 'routine' | 'urgent' | 'stat';
export type ImagingStatus     = 'requested' | 'scheduled' | 'in-progress' | 'completed' | 'cancelled';
export type ImagingExamStatus = 'pending' | 'completed';

export interface ImagingExamType {
  _id:             string;
  name:            string;
  code:            string;
  category:        ImagingCategory;
  description?:    string;
  bodyPart?:       string;
  price:           number;
  turnaroundHours: number;
  preparation?:    string;
  isActive:        boolean;
}

export interface ImagingImage {
  url:        string;
  filename:   string;
  uploadedAt: string;
  uploadedBy: { _id: string; firstName: string; lastName: string } | string;
}

export interface ImagingReport {
  text:        string;
  impression?: string;
  enteredBy:   { _id: string; firstName: string; lastName: string } | string;
  enteredAt:   string;
}

export interface ImagingExamItem {
  _id:      string;
  examType: ImagingExamType;
  status:   ImagingExamStatus;
  images:   ImagingImage[];
  report?:  ImagingReport;
}

export interface ImagingRequest {
  _id:           string;
  requestNumber: string;
  patient: {
    _id:       string;
    patientId?: string;
    user:      { firstName: string; lastName: string; email?: string };
  };
  doctor: {
    _id:       string;
    specialty: string;
    user:      { firstName: string; lastName: string };
  };
  requestedBy:   { _id: string; firstName: string; lastName: string; role?: string } | string;
  urgency:       ImagingUrgency;
  status:        ImagingStatus;
  clinicalInfo?: string;
  exams:         ImagingExamItem[];
  scheduledAt?:  string;
  completedAt?:  string;
  notes?:        string;
  createdAt:     string;
  updatedAt:     string;
}

// ── Catalogue ─────────────────────────────────────────────────────────────────

export async function getExamTypes(params?: {
  search?: string;
  category?: string;
  includeInactive?: boolean;
}): Promise<ImagingExamType[]> {
  const { data } = await api.get<{ examTypes: ImagingExamType[] }>('/imaging/exam-types', { params });
  return data.examTypes;
}

export async function createExamType(body: Partial<ImagingExamType>): Promise<ImagingExamType> {
  const { data } = await api.post<{ examType: ImagingExamType }>('/imaging/exam-types', body);
  return data.examType;
}

export async function updateExamType(id: string, body: Partial<ImagingExamType>): Promise<ImagingExamType> {
  const { data } = await api.patch<{ examType: ImagingExamType }>(`/imaging/exam-types/${id}`, body);
  return data.examType;
}

export async function deleteExamType(id: string): Promise<void> {
  await api.delete(`/imaging/exam-types/${id}`);
}

// ── Demandes ──────────────────────────────────────────────────────────────────

export interface GetRequestsParams {
  patient?: string;
  doctor?: string;
  status?: string;
  urgency?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
}

export async function getRequests(params?: GetRequestsParams): Promise<{
  requests: ImagingRequest[];
  total: number;
  page: number;
  totalPages: number;
}> {
  const { data } = await api.get('/imaging/requests', { params });
  return data;
}

export async function createRequest(body: {
  patientId:       string;
  doctorId:        string;
  consultationId?: string;
  emergencyId?:    string;
  urgency?:        ImagingUrgency;
  clinicalInfo?:   string;
  examTypeIds:     string[];
  notes?:          string;
}): Promise<ImagingRequest> {
  const { data } = await api.post<{ request: ImagingRequest }>('/imaging/requests', body);
  return data.request;
}

export async function updateRequestStatus(
  id: string,
  status: ImagingStatus,
  scheduledAt?: string,
): Promise<ImagingRequest> {
  const { data } = await api.patch<{ request: ImagingRequest }>(
    `/imaging/requests/${id}/status`, { status, scheduledAt }
  );
  return data.request;
}

export async function cancelRequest(id: string): Promise<void> {
  await api.delete(`/imaging/requests/${id}`);
}

export async function getPatientImagingHistory(patientId: string): Promise<ImagingRequest[]> {
  const { data } = await api.get<{ requests: ImagingRequest[] }>(`/imaging/patient/${patientId}`);
  return data.requests;
}

// ── Images ────────────────────────────────────────────────────────────────────

export async function uploadExamImage(
  requestId: string,
  examId:    string,
  file:      File,
): Promise<ImagingRequest> {
  const form = new FormData();
  form.append('image', file);
  const { data } = await api.post<{ request: ImagingRequest }>(
    `/imaging/requests/${requestId}/exams/${examId}/images`,
    form,
    { headers: { 'Content-Type': 'multipart/form-data' } },
  );
  return data.request;
}

export async function deleteExamImage(
  requestId:  string,
  examId:     string,
  imageIndex: number,
): Promise<ImagingRequest> {
  const { data } = await api.delete<{ request: ImagingRequest }>(
    `/imaging/requests/${requestId}/exams/${examId}/images/${imageIndex}`
  );
  return data.request;
}

// ── Comptes-rendus ────────────────────────────────────────────────────────────

export async function saveReport(
  requestId:  string,
  examId:     string,
  body: { text: string; impression?: string },
): Promise<ImagingRequest> {
  const { data } = await api.patch<{ request: ImagingRequest }>(
    `/imaging/requests/${requestId}/exams/${examId}/report`, body
  );
  return data.request;
}
