import { api } from './api';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface PortalDepartment {
  _id:          string;
  name:         string;
  code:         string;
  icon:         string;
  description?: string;
  capacity:     number;
}

export interface PortalDoctor {
  _id:                string;
  specialty:          string;
  experience:         number;
  rating:             number;
  ratingCount:        number;
  consultationFee:    number;
  teleconsultationFee?: number;
  isAvailableNow:     boolean;
  availability: {
    day:          string;
    startTime:    string;
    endTime:      string;
    slotDuration: number;
    isAvailable:  boolean;
  }[];
  user: { firstName: string; lastName: string };
}

// ── Appels API ────────────────────────────────────────────────────────────────

export const fetchPortalDepartments = (): Promise<PortalDepartment[]> =>
  api.get('/departments').then(r => r.data.departments);

export const fetchPortalDoctors = (departmentId: string): Promise<PortalDoctor[]> =>
  api.get(`/doctors?department=${departmentId}`).then(r => r.data.doctors);

// ── Helpers créneaux ──────────────────────────────────────────────────────────

const DAY_MAP: Record<number, string> = {
  0: 'sunday', 1: 'monday', 2: 'tuesday', 3: 'wednesday',
  4: 'thursday', 5: 'friday', 6: 'saturday',
};
const timeToMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const minToTime = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Génère les créneaux horaires d'un médecin pour une date donnée */
export function generateSlots(doctor: PortalDoctor, date: Date): string[] {
  const avail = doctor.availability.find(
    a => a.day === DAY_MAP[date.getDay()] && a.isAvailable
  );
  if (!avail) return [];
  const slots: string[] = [];
  let cur = timeToMin(avail.startTime);
  const end = timeToMin(avail.endTime);
  while (cur + avail.slotDuration <= end) {
    slots.push(minToTime(cur));
    cur += avail.slotDuration;
  }
  return slots;
}

/** Label "Demain 08:00" ou "Mer. 08:00" pour le prochain jour disponible */
export function getNextAvailableLabel(doctor: PortalDoctor): string {
  const today = new Date();
  const short = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
  for (let i = 1; i <= 7; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    const avail = doctor.availability.find(a => a.day === DAY_MAP[d.getDay()] && a.isAvailable);
    if (avail) {
      if (i === 1) return `Demain ${avail.startTime}`;
      return `${short[d.getDay()]}. ${avail.startTime}`;
    }
  }
  return 'Sur rendez-vous';
}

/** Les 5 prochains jours ouvrés (à partir de demain) */
export function getNextWorkdays(n = 5): Date[] {
  const result: Date[] = [];
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(0, 0, 0, 0);
  while (result.length < n) {
    if (d.getDay() !== 0 && d.getDay() !== 6) result.push(new Date(d));
    d.setDate(d.getDate() + 1);
  }
  return result;
}

/** Formate une date en "Jeudi 7 mai" */
export function formatDateLabel(d: Date): string {
  const days   = ['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'];
  const months = ['jan.','fév.','mars','avr.','mai','juin','juil.','août','sep.','oct.','nov.','déc.'];
  return `${days[d.getDay()]} ${d.getDate()} ${months[d.getMonth()]}`;
}

/** Formate une date courte "Jeu. 7" pour le sélecteur */
export function formatDateShort(d: Date): { day: string; num: number } {
  const short = ['Dim','Lun','Mar','Mer','Jeu','Ven','Sam'];
  return { day: short[d.getDay()], num: d.getDate() };
}

// ── Réservation (requiert auth patient) ──────────────────────────────────────

export interface BookingPayload {
  patient:     string;
  doctor:      string;
  department:  string;
  date:        string;
  startTime:   string;
  endTime:     string;
  motif:       string;
  type:        'in-person' | 'teleconsultation';
  fee:         number;
}

export const createPatientAppointment = (payload: BookingPayload): Promise<unknown> =>
  api.post('/appointments', payload).then(r => r.data);

// ── Mes rendez-vous ───────────────────────────────────────────────────────────

export interface MyAppointment {
  _id:       string;
  date:      string;
  startTime: string;
  endTime:   string;
  motif:     string;
  type:      'in-person' | 'teleconsultation';
  status:    'pending' | 'confirmed' | 'completed' | 'cancelled' | 'no-show';
  fee:       number;
  doctor: {
    _id:      string;
    specialty: string;
    user: { firstName: string; lastName: string };
  };
  department?: { name: string };
}

export const fetchMyAppointments = (patientId: string): Promise<MyAppointment[]> =>
  api.get(`/appointments?patient=${patientId}&limit=50`).then(r => r.data.appointments);

// ── Profil patient : mise à jour personnelle ──────────────────────────────────

export interface PersonalInfoPayload {
  firstName?:        string;
  lastName?:         string;
  phone?:            string;
  address?:          { street?: string; city: string; region?: string; country: string };
  emergencyContact?: { name: string; phone: string; relationship: string };
}

export const updatePersonalInfo = (payload: PersonalInfoPayload): Promise<{ patient: import('../types').Patient }> =>
  api.patch('/patients/me', payload).then(r => r.data);

export const uploadMyAvatar = (file: File): Promise<{ avatar: string }> => {
  const form = new FormData();
  form.append('avatar', file);
  return api.post('/patients/me/avatar', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }).then(r => r.data);
};

export const changeMyPassword = (
  newPassword: string,
  currentPassword?: string,
): Promise<{ token: string; user: import('../types').User }> =>
  api.patch('/auth/change-password', { newPassword, currentPassword }).then(r => r.data);
