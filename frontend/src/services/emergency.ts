import { api } from './api';

export type TriageLevel = 1 | 2 | 3 | 4 | 5;
export type EmergencyStatus = 'waiting' | 'in-progress' | 'discharged';
export type Orientation = 'hospitalisation' | 'consultation' | 'sortie' | 'transfert' | 'deces';

export interface EmergencyVitals {
  bloodPressure?:    string;
  heartRate?:        number;
  temperature?:      number;
  oxygenSaturation?: number;
}

export interface DepartmentItem {
  _id:   string;
  name:  string;
  code:  string;
  icon:  string;
  floor?: string;
}

export interface LinkedPatientInfo {
  _id:      string;
  patientId: string;
  user:     { firstName: string; lastName: string; avatar?: string };
}

export interface ActiveEmergencyInfo {
  patientId:       string;
  triageLevel:     TriageLevel;
  arrivalTime:     string;
  takenInChargeAt?: string;
  emergencyId:     string;
}

export interface Emergency {
  _id:             string;
  patientName:     string;
  patientAge?:     number;
  patientGender?:  'M' | 'F';
  triageLevel:     TriageLevel;
  status:          EmergencyStatus;
  motif:           string;
  arrivalTime:     string;
  vitals?:         EmergencyVitals;
  linkedPatient?:  LinkedPatientInfo;
  assignedDoctor?: {
    _id: string;
    specialty: string;
    user: { firstName: string; lastName: string };
  };
  department?:           DepartmentItem;
  orientation?:          Orientation;
  departmentDestination?: DepartmentItem;
  diagnosisRetenu?:       string;
  ordonnanceSortie?:      string;
  notes?:                 string;
  takenInChargeAt?:       string;
  dischargedAt?:          string;
  createdBy:        { _id: string; firstName: string; lastName: string; role: string };
  createdAt:        string;
}

export interface CreateEmergencyPayload {
  patientName:    string;
  patientAge?:    number;
  patientGender?: 'M' | 'F';
  triageLevel:    TriageLevel;
  motif:          string;
  vitals?:        EmergencyVitals;
  notes?:         string;
}

export interface UpdateEmergencyPayload {
  status?:               EmergencyStatus;
  triageLevel?:          TriageLevel;
  vitals?:               EmergencyVitals;
  linkedPatient?:        string;
  assignedDoctor?:       string;
  department?:           string;
  orientation?:          Orientation;
  departmentDestination?: string;
  diagnosisRetenu?:      string;
  ordonnanceSortie?:     string;
  notes?:                string;
  takenInChargeAt?:      string;
  dischargedAt?:         string;
}

export const getEmergencies = (params?: Record<string, unknown>) =>
  api.get('/emergencies', { params }).then(r => r.data as { emergencies: Emergency[] });

export const createEmergency = (payload: CreateEmergencyPayload) =>
  api.post('/emergencies', payload).then(r => r.data as { emergency: Emergency });

export const updateEmergency = (id: string, payload: UpdateEmergencyPayload) =>
  api.patch(`/emergencies/${id}`, payload).then(r => r.data as { emergency: Emergency });

export const deleteEmergency = (id: string) =>
  api.delete(`/emergencies/${id}`).then(r => r.data);

export const getDepartments = () =>
  api.get('/departments').then(r => r.data as { departments: DepartmentItem[] });

export const getActiveLinkedPatients = () =>
  api.get('/emergencies/active-linked-patients').then(r => r.data as { activeEmergencies: ActiveEmergencyInfo[] });

export const promoteToPatient = (emergencyId: string, payload: { email: string; skipEmail?: boolean }) =>
  api.post(`/emergencies/${emergencyId}/promote-to-patient`, payload)
    .then(r => r.data as { patient: any; emergency: Emergency; tempPassword: string });

export const getPatientEmergencies = (patientId: string) =>
  api.get(`/patients/${patientId}/emergencies`)
    .then(r => r.data as { emergencies: Emergency[] });
