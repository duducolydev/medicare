import { api } from './api';
import type { Payment, PaymentMethod } from './payments';

// ── Types ─────────────────────────────────────────────────────────────────────

export type AdmissionRequestType   = 'programmee' | 'urgence' | 'transfert' | 'consultation';
export type AdmissionRequestStatus = 'pending' | 'approved' | 'admitted' | 'refused' | 'cancelled';
export type AdmissionOrigin        = 'domicile' | 'urgences' | 'consultation' | 'autre-structure' | 'transfert-interne';

export interface Formalities {
  identityVerified:  boolean;
  consentSigned:     boolean;
  insuranceVerified: boolean;
  depositSettled:    boolean;
}

export interface AdmissionRequest {
  _id:           string;
  requestNumber: string;
  patient: {
    _id: string; patientId?: string;
    user: { firstName: string; lastName: string; phone?: string; email?: string };
    insurance?: { provider?: string; memberId?: string; coverage?: number };
  };
  type:          AdmissionRequestType;
  status:        AdmissionRequestStatus;
  plannedDate:   string;
  department:    { _id: string; name: string; code?: string };
  doctor:        { _id: string; specialty?: string; user: { firstName: string; lastName: string } };
  motif:         string;
  diagnosis?:    string;
  expectedDays?: number;
  origin:        AdmissionOrigin;
  originDetail?: string;
  insurer?:      { _id: string; name: string; code: string; type: string };
  coverageRate?: number;
  insuranceNote?: string;
  depositRequired: number;
  depositPaid:     number;
  /** Reste à verser, calculé par le serveur */
  depositBalance:  number;
  formalities:   Formalities;
  accompanyingPerson?: { name?: string; phone?: string; relationship?: string };
  roomRef?:      { _id: string; number: string; type?: string; dailyRate?: number } | string;
  bedNumber?:    string;
  admission?:    { _id: string; admissionDate: string; status: string; room?: string; bedNumber?: string };
  admittedAt?:   string;
  approvedBy?:   { _id: string; firstName: string; lastName: string };
  approvedAt?:   string;
  refusalReason?: string;
  notes?:        string;
  createdBy?:    { _id: string; firstName: string; lastName: string; role?: string };
  createdAt:     string;
}

export interface AdmissionDeskStats {
  pending:   number;
  approved:  number;
  admitted:  number;
  refused:   number;
  cancelled: number;
  todayPlanned:    number;
  admittedToday:   number;
  depositRequired: number;
  depositPaid:     number;
  depositDue:      number;
  /** Entrées prévues dépassées, patient non admis */
  overdue:         number;
}

// ── Libellés ──────────────────────────────────────────────────────────────────

export const TYPE_LABEL: Record<AdmissionRequestType, string> = {
  programmee:   'Programmée',
  urgence:      'Urgence',
  transfert:    'Transfert',
  consultation: 'Suite de consultation',
};

export const ORIGIN_LABEL: Record<AdmissionOrigin, string> = {
  domicile:            'Domicile',
  urgences:            'Urgences',
  consultation:        'Consultation',
  'autre-structure':   'Autre structure',
  'transfert-interne': 'Transfert interne',
};

export const STATUS_LABEL: Record<AdmissionRequestStatus, string> = {
  pending: 'À valider', approved: 'Validé', admitted: 'Admis', refused: 'Refusé', cancelled: 'Annulé',
};

export const STATUS_TONE: Record<AdmissionRequestStatus, 'neutral' | 'info' | 'warning' | 'success' | 'danger'> = {
  pending: 'warning', approved: 'info', admitted: 'success', refused: 'danger', cancelled: 'neutral',
};

export const FORMALITY_LABEL: Record<keyof Formalities, string> = {
  identityVerified:  'Identité vérifiée',
  consentSigned:     'Consentement signé',
  insuranceVerified: 'Couverture vérifiée',
  depositSettled:    'Acompte réglé',
};

/** Formalités opposables, exigées pour admettre le patient. */
export const BLOCKING_FORMALITIES: (keyof Formalities)[] = ['identityVerified', 'consentSigned'];

// ── API ───────────────────────────────────────────────────────────────────────

export const getRequests = (params: {
  status?: string; type?: string; department?: string; patient?: string;
  dateFrom?: string; dateTo?: string; search?: string; page?: number; limit?: number;
} = {}) => {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== '') q.set(k, String(v)); });
  return api.get(`/admissions-desk/requests?${q.toString()}`)
    .then(r => r.data as { requests: AdmissionRequest[]; total: number; page: number; totalPages: number });
};

export const getDeskStats = () =>
  api.get('/admissions-desk/stats').then(r => r.data as AdmissionDeskStats);

export const getRequestById = (id: string) =>
  api.get(`/admissions-desk/requests/${id}`)
    .then(r => r.data as { request: AdmissionRequest; payments: Payment[] });

export interface CreateRequestPayload {
  patient:      string;
  department:   string;
  doctor:       string;
  motif:        string;
  diagnosis?:   string;
  type?:        AdmissionRequestType;
  origin?:      AdmissionOrigin;
  originDetail?: string;
  plannedDate?: string;
  expectedDays?: number;
  depositRequired?: number;
  roomRef?:     string;
  bedNumber?:   string;
  accompanyingPerson?: { name?: string; phone?: string; relationship?: string };
  notes?:       string;
}

export const createRequest = (payload: CreateRequestPayload) =>
  api.post('/admissions-desk/requests', payload).then(r => r.data as { request: AdmissionRequest });

export const updateRequest = (id: string, payload: Partial<CreateRequestPayload> & {
  formalities?: Partial<Formalities>; coverageRate?: number; insuranceNote?: string;
}) => api.patch(`/admissions-desk/requests/${id}`, payload).then(r => r.data as { request: AdmissionRequest });

export const approveRequest = (id: string) =>
  api.post(`/admissions-desk/requests/${id}/approve`).then(r => r.data as { request: AdmissionRequest });

export const refuseRequest = (id: string, reason: string) =>
  api.post(`/admissions-desk/requests/${id}/refuse`, { reason }).then(r => r.data as { request: AdmissionRequest });

export const cancelRequest = (id: string, reason?: string) =>
  api.delete(`/admissions-desk/requests/${id}`, { data: { reason } })
    .then(r => r.data as { request: AdmissionRequest });

export const registerDeposit = (id: string, body: {
  amount: number; method: PaymentMethod; reference?: string; notes?: string;
}) => api.post(`/admissions-desk/requests/${id}/deposit`, body)
  .then(r => r.data as { payment: Payment; request: AdmissionRequest });

export const admitRequest = (id: string, body: { roomRef?: string; bedNumber?: string; waiveDeposit?: boolean } = {}) =>
  api.post(`/admissions-desk/requests/${id}/admit`, body)
    .then(r => r.data as { request: AdmissionRequest; admission: { _id: string; room?: string; bedNumber?: string } });

export const downloadTicket = async (id: string, requestNumber: string): Promise<void> => {
  const response = await api.get(`/admissions-desk/requests/${id}/ticket`, { responseType: 'blob' });
  const href = URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = href;
  a.download = `${requestNumber}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(href);
};
