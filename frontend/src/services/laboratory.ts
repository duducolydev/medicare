import { api } from './api';

// ── Types ─────────────────────────────────────────────────────────────────────

export type LabCategory =
  | 'hematologie' | 'biochimie'    | 'microbiologie'
  | 'immunologie' | 'hormonologie' | 'coagulation'
  | 'urologie'    | 'parasitologie'| 'autre';

export type LabUrgency       = 'routine' | 'urgent' | 'stat';
export type LabRequestStatus = 'requested' | 'sample-collected' | 'in-progress' | 'completed' | 'cancelled';
export type LabFlag          = 'H' | 'L' | 'HH' | 'LL' | 'POS' | 'NEG';

export interface LabTest {
  _id:             string;
  name:            string;
  code:            string;
  category:        LabCategory;
  categoryLabel?:  string;
  description?:    string;
  unit?:           string;
  normalRange?: {
    min?:  number;
    max?:  number;
    text?: string;
  };
  price:           number;
  turnaroundHours: number;
  isActive:        boolean;
}

export interface LabTestResult {
  value:          string;
  numericValue?:  number;
  isAbnormal:     boolean;
  flag?:          LabFlag;
  comment?:       string;
  enteredBy?: { _id: string; firstName: string; lastName: string };
  enteredAt?:     string;
}

export interface LabTestItem {
  test:    LabTest;
  status:  'pending' | 'completed';
  result?: LabTestResult;
}

export interface LabRequest {
  _id:              string;
  requestNumber:    string;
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
  consultation?: string;
  emergency?:    string;
  urgency:       LabUrgency;
  status:        LabRequestStatus;
  clinicalInfo?: string;
  tests:         LabTestItem[];
  sampleCollectedAt?: string;
  completedAt?:  string;
  notes?:        string;
  requestedBy:   { _id: string; firstName: string; lastName: string; role: string };
  createdAt:     string;
}

// ── Catalogue ─────────────────────────────────────────────────────────────────

export const getLabTests = (params?: { search?: string; category?: string; includeInactive?: boolean }) =>
  api.get('/lab/tests', { params }).then(r => r.data as { tests: LabTest[] });

export const createLabTest = (data: Partial<LabTest>) =>
  api.post('/lab/tests', data).then(r => r.data as { test: LabTest });

export const updateLabTest = (id: string, data: Partial<LabTest>) =>
  api.patch(`/lab/tests/${id}`, data).then(r => r.data as { test: LabTest });

export const deleteLabTestEntry = (id: string) =>
  api.delete(`/lab/tests/${id}`).then(r => r.data);

export const permanentDeleteLabTest = (id: string) =>
  api.delete(`/lab/tests/${id}/permanent`).then(r => r.data);

// ── Demandes ──────────────────────────────────────────────────────────────────

export interface LabRequestListParams {
  page?:     number;
  limit?:    number;
  patient?:  string;
  doctor?:   string;
  status?:   string;
  urgency?:  string;
  dateFrom?: string;
  dateTo?:   string;
}

export const getLabRequests = (params: LabRequestListParams = {}) => {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== '') q.set(k, String(v)); });
  return api.get(`/lab/requests?${q.toString()}`).then(r => r.data as { requests: LabRequest[]; total: number; page: number; totalPages: number });
};

export const createLabRequest = (data: {
  patientId:       string;
  doctorId:        string;
  testIds:         string[];
  urgency?:        LabUrgency;
  clinicalInfo?:   string;
  consultationId?: string;
  emergencyId?:    string;
  notes?:          string;
}) => api.post('/lab/requests', data).then(r => r.data as { request: LabRequest });

export const getLabRequestById = (id: string) =>
  api.get(`/lab/requests/${id}`).then(r => r.data as { request: LabRequest });

export const updateLabRequestStatus = (id: string, data: { status?: string; notes?: string }) =>
  api.patch(`/lab/requests/${id}`, data).then(r => r.data as { request: LabRequest });

export interface TestResultInput {
  testIndex:     number;
  value:         string;
  numericValue?: number;
  isAbnormal:    boolean;
  flag?:         LabFlag;
  comment?:      string;
}

export const saveTestResults = (id: string, results: TestResultInput[]) =>
  api.post(`/lab/requests/${id}/results`, { results }).then(r => r.data as { request: LabRequest });

export const getPatientLabHistory = (patientId: string) =>
  api.get(`/lab/patient/${patientId}`).then(r => r.data as { requests: LabRequest[] });

export const cancelLabRequest = (id: string) =>
  api.delete(`/lab/requests/${id}`).then(r => r.data);
