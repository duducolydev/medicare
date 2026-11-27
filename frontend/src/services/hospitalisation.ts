import { api } from './api';

export type AdmissionStatus = 'admitted' | 'in-care' | 'discharged';
export type AdmissionSource = 'urgences' | 'consultation' | 'direct';

export interface AdmissionVitals {
  bloodPressure?:    string;
  heartRate?:        number;
  temperature?:      number;
  oxygenSaturation?: number;
  weight?:           number;
}

export interface AdmissionPatient {
  _id:      string;
  patientId: string;
  user:     { firstName: string; lastName: string; avatar?: string };
}

export interface AdmissionDoctor {
  _id:       string;
  specialty: string;
  user:      { _id?: string; firstName: string; lastName: string };
}

export interface AdmissionDepartment {
  _id:    string;
  name:   string;
  code:   string;
  icon:   string;
  floor?: string;
}

export interface Admission {
  _id:             string;
  patient:         AdmissionPatient;
  doctor:          AdmissionDoctor;
  department:      AdmissionDepartment;
  room?:           string;
  /** Peuplé par l'API : objet chambre (dailyRate sert à la facturation du séjour) */
  roomRef?:        string | { _id: string; number: string; floor?: string; type: string; status: string; dailyRate?: number };
  bedNumber?:      string;
  admissionDate:   string;
  dischargeDate?:  string;
  status:          AdmissionStatus;
  motif:           string;
  diagnosis?:      string;
  admissionSource: AdmissionSource;
  vitals?:         AdmissionVitals;
  notes?:          string;
  dischargeNotes?: string;
  createdBy:       { _id: string; firstName: string; lastName: string };
  createdAt:       string;
}

export interface AdmissionStats {
  admitted:        number;
  inCare:          number;
  dischargedToday: number;
  totalActive:     number;
  avgStayDays:     number;
}

export interface CreateAdmissionPayload {
  patient:         string;
  doctor:          string;
  department:      string;
  room?:           string;
  roomRef?:        string;
  bedNumber?:      string;
  motif:           string;
  admissionSource?: AdmissionSource;
  vitals?:         AdmissionVitals;
  notes?:          string;
  admissionDate?:  string;
}

export interface UpdateAdmissionPayload {
  room?:       string;
  vitals?:     AdmissionVitals;
  notes?:      string;
  doctor?:     string;
  department?: string;
  status?:     AdmissionStatus;
}

export interface DischargePayload {
  diagnosis:      string;
  dischargeNotes?: string;
  dischargeDate?:  string;
}

export const getAdmissionStats = () =>
  api.get('/admissions/stats').then(r => r.data as AdmissionStats);

export const getAdmissions = (params?: Record<string, unknown>) =>
  api.get('/admissions', { params }).then(r => r.data as { admissions: Admission[]; total: number });

export const createAdmission = (payload: CreateAdmissionPayload) =>
  api.post('/admissions', payload).then(r => r.data as { admission: Admission });

export const updateAdmission = (id: string, payload: UpdateAdmissionPayload) =>
  api.patch(`/admissions/${id}`, payload).then(r => r.data as { admission: Admission });

export const dischargeAdmission = (id: string, payload: DischargePayload) =>
  api.post(`/admissions/${id}/discharge`, payload).then(r => r.data as { admission: Admission });

export const deleteAdmission = (id: string) =>
  api.delete(`/admissions/${id}`).then(r => r.data);
