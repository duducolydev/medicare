import { api } from './api';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface AgendaAppointment {
  _id:              string;
  startTime:        string;
  endTime:          string;
  date:             string;
  motif:            string;
  type:             'in-person' | 'teleconsultation';
  status:           'pending' | 'confirmed' | 'completed' | 'cancelled' | 'no-show';
  fee:              number;
  teleconsultLink?: string;
  patient: {
    _id:               string;
    patientId?:        string;
    dateOfBirth?:      string;
    gender?:           string;
    bloodGroup?:       string;
    allergies?:        string[];
    chronicConditions?: string[];
    isVip?:            boolean;
    insurance?: { provider: string; memberId: string; coverage: number };
    user: { firstName: string; lastName: string; phone?: string };
  };
  doctor: {
    _id:       string;
    specialty: string;
    user: { firstName: string; lastName: string };
  };
  department?: { name: string; code?: string };
}

export interface AgendaDoctor {
  _id:           string;
  specialty:     string;
  isAvailableNow: boolean;
  user: { firstName: string; lastName: string };
}

export interface AgendaDepartment {
  _id:  string;
  name: string;
  icon: string;
}

export interface NewAppointmentPayload {
  patient:     string;
  doctor:      string;
  department?: string;
  date:        string;
  startTime:   string;
  endTime:     string;
  motif:       string;
  type:        'in-person' | 'teleconsultation';
  fee:         number;
}

// ── Appels API ────────────────────────────────────────────────────────────────

export const fetchWeekAppointments = (
  dateFrom: string,
  dateTo:   string,
  myOnly = false,
): Promise<AgendaAppointment[]> =>
  api.get(`/appointments?dateFrom=${dateFrom}&dateTo=${dateTo}&limit=200${myOnly ? '&myAppointments=true' : ''}`)
     .then(r => r.data.appointments);

export const fetchAgendaDoctors = (): Promise<AgendaDoctor[]> =>
  api.get('/doctors').then(r => r.data.doctors);

export const fetchAgendaDepartments = (): Promise<AgendaDepartment[]> =>
  api.get('/departments').then(r => r.data.departments ?? []);

export const fetchPatientHistory = (patientId: string): Promise<AgendaAppointment[]> =>
  api.get(`/appointments?patient=${patientId}&limit=10`).then(r => r.data.appointments);

export const updateAppointmentStatus = (
  id:      string,
  status:  string,
  reason?: string,
): Promise<AgendaAppointment> =>
  api.patch(`/appointments/${id}/status`, {
    status,
    ...(reason ? { cancelledReason: reason } : {}),
  }).then(r => r.data.appointment);

export const createAgendaAppointment = (
  payload: NewAppointmentPayload,
): Promise<AgendaAppointment> =>
  api.post('/appointments', payload).then(r => r.data.appointment);

export const sendTeleconsultEmail = (id: string): Promise<{ message: string; joinUrl: string }> =>
  api.post(`/appointments/${id}/send-teleconsult`).then(r => r.data);

export const fetchJitsiToken = (id: string): Promise<{ token: string; room: string; domain: string }> =>
  api.get(`/appointments/${id}/jitsi-token`).then(r => r.data);

export const fetchPatientJitsiUrl = (id: string): Promise<{ url: string }> =>
  api.get(`/appointments/${id}/patient-jitsi-token`).then(r => r.data);
