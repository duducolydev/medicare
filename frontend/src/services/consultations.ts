import { api } from './api';
import type { PatientDocument } from '../types';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface ConsultationVitals {
  bloodPressure?:    string;
  heartRate?:        number;
  temperature?:      number;
  weight?:           number;
  height?:           number;
  oxygenSaturation?: number;
}

export interface PrescriptionRow {
  medication:    string;
  dosage:        string;
  frequency:     string;
  duration:      string;
  instructions?: string;
  /** Médicament du catalogue Pharmacie — permet la délivrance depuis l'ordonnance.
   *  Absent = prescription saisie en texte libre. */
  drug?:         string | { _id: string; name: string } | null;
  /** Quantité à délivrer, dans l'unité du médicament */
  quantity?:     number;
  /** Renseignés par la Pharmacie une fois la ligne délivrée */
  dispensedAt?:  string;
}

export interface ConsultationPayload {
  appointmentId:   string;
  type?:           string;
  vitals?:         ConsultationVitals;
  chiefComplaint?: string;
  symptoms?:       string;
  examination?:    string;
  diagnosis?:      string;
  treatment?:      string;
  prescriptions:   PrescriptionRow[];
  notes?:          string;
  followUpDate?:   string;
}

export interface Consultation {
  _id:            string;
  patient: {
    _id:          string;
    user:         { firstName: string; lastName: string; email?: string };
    patientId?:   string;
    dateOfBirth?: string;
    gender?:      string;
    bloodGroup?:  string;
    allergies?:   string[];
  };
  doctor:         { _id: string; user: { firstName: string; lastName: string }; specialty: string; consultationFee?: number };
  appointment?:   { _id: string; date: string; startTime: string; endTime: string; motif: string; type: string; status: string };
  date:           string;
  type:           string;
  vitals?:        ConsultationVitals;
  chiefComplaint?: string;
  diagnosis?:     string;
  treatment?:     string;
  notes?:         string;
  prescriptions:  PrescriptionRow[];
  followUpDate?:  string;
}

// ── API ───────────────────────────────────────────────────────────────────────

export const createConsultation = (
  payload: ConsultationPayload,
): Promise<{ consultation: Consultation; documents: PatientDocument[] }> =>
  api.post('/consultations', payload).then(r => r.data);

export const getConsultationByAppointment = (
  appointmentId: string,
): Promise<Consultation | null> =>
  api.get(`/consultations?appointment=${appointmentId}`).then(r => r.data.consultation);

export interface ConsultationListParams {
  page?:            number;
  limit?:           number;
  doctor?:          string;
  patient?:         string;
  type?:            string;
  dateFrom?:        string;
  dateTo?:          string;
  myConsultations?: boolean;
}

export interface ConsultationListResponse {
  consultations: Consultation[];
  total:         number;
  page:          number;
  totalPages:    number;
}

export const getConsultations = (params: ConsultationListParams = {}): Promise<ConsultationListResponse> => {
  const q = new URLSearchParams();
  if (params.page)            q.set('page',   String(params.page));
  if (params.limit)           q.set('limit',  String(params.limit));
  if (params.doctor)          q.set('doctor', params.doctor);
  if (params.patient)         q.set('patient', params.patient);
  if (params.type)            q.set('type',   params.type);
  if (params.dateFrom)        q.set('dateFrom', params.dateFrom);
  if (params.dateTo)          q.set('dateTo',   params.dateTo);
  if (params.myConsultations) q.set('myConsultations', 'true');
  return api.get(`/consultations/list?${q.toString()}`).then(r => r.data);
};
