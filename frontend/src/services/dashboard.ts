import { api } from './api';

// ── Types réponse API ──────────────────────────────────────────────────────────

export interface TodayStats {
  total:     number;
  confirmed: number;
  completed: number;
  cancelled: number;
  revenue:   number;
}

export interface DashboardAppointment {
  _id:       string;
  startTime: string;
  motif:     string;
  type:      'in-person' | 'teleconsultation';
  status:    'pending' | 'confirmed' | 'completed' | 'cancelled' | 'no-show';
  fee:       number;
  paymentStatus: string;
  patient: {
    _id:         string;
    dateOfBirth: string;
    user: { firstName: string; lastName: string };
  };
  doctor: {
    _id:      string;
    specialty: string;
    user: { firstName: string; lastName: string };
  };
  department?: { name: string };
}

export interface WeeklyStat {
  label:   string;
  date:    string;
  total:   number;
  honored: number;
}

// ── Appels API ────────────────────────────────────────────────────────────────

export const fetchTodayStats = (date?: string): Promise<TodayStats> =>
  api.get(`/appointments/stats/today${date ? `?date=${date}` : ''}`).then(r => r.data);

export const fetchTodayAppointments = (): Promise<DashboardAppointment[]> => {
  const today = new Date().toISOString().split('T')[0];
  return api.get(`/appointments?date=${today}&limit=20`).then(r => r.data.appointments);
};

export const fetchWeeklyStats = (period = '7d'): Promise<WeeklyStat[]> =>
  api.get(`/appointments/stats/weekly?period=${period}`).then(r => r.data.stats);

// ── Helpers ───────────────────────────────────────────────────────────────────

export function calcAge(dateOfBirth?: string): number {
  if (!dateOfBirth) return 0;
  return Math.floor((Date.now() - new Date(dateOfBirth).getTime()) / 31_557_600_000);
}

export function calcDelta(current: number, prev: number): { label: string; type: 'up' | 'down' | 'neutral' } {
  if (prev === 0) return { label: '—', type: 'neutral' };
  const pct = Math.round(((current - prev) / prev) * 100);
  return { label: `${pct >= 0 ? '+' : ''}${pct}%`, type: pct >= 0 ? 'up' : 'down' };
}

// ── Compteurs d'alertes ───────────────────────────────────────────────────────

export interface AlertCounts {
  stockCritical:     number;
  activeEmergencies: number;
  pendingInvoices:   number;
}

export const fetchAlertCounts = (): Promise<AlertCounts> =>
  Promise.allSettled([
    api.get('/pharmacy/alerts').then(r => Number(r.data.alertCount ?? 0)),
    api.get('/emergencies?limit=50').then(r =>
      ((r.data.emergencies ?? []) as { status: string }[])
        .filter(e => e.status === 'waiting' || e.status === 'in-progress').length
    ),
    api.get('/billing/invoices/stats').then(r => Number(r.data.draft ?? 0) + Number(r.data.sent ?? 0)),
  ]).then(([stock, emerg, billing]) => ({
    stockCritical:     stock.status   === 'fulfilled' ? stock.value   : 0,
    activeEmergencies: emerg.status   === 'fulfilled' ? emerg.value   : 0,
    pendingInvoices:   billing.status === 'fulfilled' ? billing.value : 0,
  }));

// ── Activité récente ──────────────────────────────────────────────────────────

export interface RecentConsultation {
  _id:        string;
  date:       string;
  type:       string;
  diagnosis?: string;
  patient: { user: { firstName: string; lastName: string } };
  doctor:  { specialty: string; user: { firstName: string; lastName: string } };
}

export interface RecentPatient {
  _id:       string;
  createdAt: string;
  gender:    string;
  user: { firstName: string; lastName: string };
}

export const fetchRecentActivity = (): Promise<{ consultations: RecentConsultation[]; patients: RecentPatient[] }> =>
  Promise.all([
    api.get('/consultations/list?limit=5').then(r => (r.data.consultations ?? []) as RecentConsultation[]).catch(() => [] as RecentConsultation[]),
    api.get('/patients?limit=5').then(r =>         (r.data.patients      ?? []) as RecentPatient[]).catch(()       => [] as RecentPatient[]),
  ]).then(([consultations, patients]) => ({ consultations, patients }));

// ─────────────────────────────────────────────────────────────────────────────

export function formatRevenue(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2).replace(/\.?0+$/, '')}M`;
  if (value >= 1_000)     return `${(value / 1_000).toFixed(0)}K`;
  return String(value);
}
