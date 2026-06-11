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

export const fetchWeeklyStats = (): Promise<WeeklyStat[]> =>
  api.get('/appointments/stats/weekly').then(r => r.data.stats);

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

export function formatRevenue(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2).replace(/\.?0+$/, '')}M`;
  if (value >= 1_000)     return `${(value / 1_000).toFixed(0)}K`;
  return String(value);
}
