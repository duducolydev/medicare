import { api } from './api';

// ── Médecins ──────────────────────────────────────────────────────────────────

export interface CreateDoctorPayload {
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  specialty: string;
  department: string;
  licenseNumber: string;
  consultationFee: number;
  teleconsultationFee?: number;
  experience?: number;
  bio?: string;
  availability?: {
    day: string;
    startTime: string;
    endTime: string;
    slotDuration: number;
    isAvailable: boolean;
  }[];
}

export const adminGetAllDoctors = (params?: Record<string, unknown>) =>
  api.get('/doctors', { params }).then(r => r.data);

export const adminCreateDoctor = (payload: CreateDoctorPayload) =>
  api.post('/doctors', payload).then(r => r.data);

export const adminUpdateDoctor = (id: string, payload: Partial<CreateDoctorPayload> & Record<string, unknown>) =>
  api.patch(`/doctors/${id}`, payload).then(r => r.data);

export const adminDeleteDoctor = (id: string) =>
  api.delete(`/doctors/${id}`).then(r => r.data);

export const adminReactivateDoctor = (id: string) =>
  api.patch(`/doctors/${id}/reactivate`).then(r => r.data);

export const adminResendDoctorEmail = (id: string) =>
  api.post(`/doctors/${id}/resend-email`).then(r => r.data);

// ── Personnel non médecin ─────────────────────────────────────────────────────

export interface DriverLicense {
  number: string;
  category: string;
  expiryDate: string;
}

export interface CreateStaffPayload {
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  roleId: string;
  position?: string;
  driverLicense?: DriverLicense;
}

export const adminGetAllStaff = (params?: Record<string, unknown>) =>
  api.get('/staff', { params }).then(r => r.data);

export const adminCreateStaff = (payload: CreateStaffPayload) =>
  api.post('/staff', payload).then(r => r.data);

export const adminUpdateStaff = (id: string, payload: Partial<CreateStaffPayload> & Record<string, unknown>) =>
  api.patch(`/staff/${id}`, payload).then(r => r.data);

export const adminDeleteStaff = (id: string) =>
  api.delete(`/staff/${id}`).then(r => r.data);

export const adminReactivateStaff = (id: string) =>
  api.patch(`/staff/${id}/reactivate`).then(r => r.data);

export const adminResendStaffEmail = (id: string) =>
  api.post(`/staff/${id}/resend-email`).then(r => r.data);

export const adminUploadStaffAvatar = (id: string, file: File) => {
  const fd = new FormData();
  fd.append('avatar', file);
  return api.post(`/staff/${id}/avatar`, fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }).then(r => r.data);
};

// ── Profil utilisateur (toutes les rôles) ────────────────────────────────────

export const updateMyProfile = (data: { firstName?: string; lastName?: string; phone?: string }) =>
  api.patch('/auth/me', data).then(r => r.data);

export const uploadMyAvatar = (file: File) => {
  const fd = new FormData();
  fd.append('avatar', file);
  return api.post('/auth/me/avatar', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }).then(r => r.data);
};

// ── Profil médecin (rôle doctor) ─────────────────────────────────────────────

export const getMyDoctorProfile = () =>
  api.get('/doctors/me').then(r => r.data);

export const updateMyDoctorProfile = (id: string, payload: Record<string, unknown>) =>
  api.patch(`/doctors/${id}`, payload).then(r => r.data);

// ── Rôles système ──────────────────────────────────────────────────────────────

export const getAllRoles = () =>
  api.get('/roles').then(r => r.data);
