import { api } from './api';

// ── Types ─────────────────────────────────────────────────────────────────────

export type LeaveType   = 'conge_paye' | 'maladie' | 'sans_solde' | 'maternite_paternite' | 'formation' | 'autre';
export type LeaveStatus = 'en_attente' | 'approuve' | 'refuse' | 'annule';

export interface LeaveStaff {
  _id: string; firstName: string; lastName: string; avatar?: string; role: 'doctor' | 'staff';
}

export interface LeaveRequest {
  _id:         string;
  staff:       LeaveStaff;
  staffRole:   'doctor' | 'staff';
  type:        LeaveType;
  startDate:   string;
  endDate:     string;
  days:        number;
  reason?:     string;
  status:      LeaveStatus;
  requestedBy: { _id: string; firstName: string; lastName: string };
  reviewedBy?: { _id: string; firstName: string; lastName: string };
  reviewedAt?: string;
  reviewNote?: string;
  createdAt:   string;
}

export interface LeaveStats {
  pending:           number;
  onLeaveToday:      number;
  approvedThisMonth: number;
}

export interface LeaveBalance {
  year:      number;
  quota:     number;
  used:      number;
  remaining: number;
}

export interface LeaveBalanceEntry extends LeaveBalance {
  staff: LeaveStaff;
}

// ── Tableau de bord ───────────────────────────────────────────────────────────

export const getLeaveStats = () =>
  api.get('/leaves/stats').then(r => r.data as LeaveStats);

export const getCurrentLeaves = () =>
  api.get('/leaves/current').then(r => r.data as { leaves: LeaveRequest[] });

export const getMyLeaveBalance = () =>
  api.get('/leaves/balance').then(r => r.data as LeaveBalance);

export const getLeaveBalances = () =>
  api.get('/leaves/balances').then(r => r.data as { year: number; balances: LeaveBalanceEntry[] });

// ── Demandes ──────────────────────────────────────────────────────────────────

export const getLeaveRequests = (params?: { status?: string; type?: string; staff?: string }) =>
  api.get('/leaves', { params }).then(r => r.data as { requests: LeaveRequest[] });

export const createLeaveRequest = (data: { type: LeaveType; startDate: string; endDate: string; reason?: string; staffId?: string }) =>
  api.post('/leaves', data).then(r => r.data as { request: LeaveRequest });

export const updateLeaveRequest = (id: string, data: Partial<{ type: LeaveType; startDate: string; endDate: string; reason: string; status: 'annule' }>) =>
  api.patch(`/leaves/${id}`, data).then(r => r.data as { request: LeaveRequest });

/** Garde planifiée pendant un congé approuvé, à réaffecter. */
export interface ShiftConflict { date: string; type: string; startTime: string; endTime: string }

export const updateLeaveStatus = (id: string, status: 'approuve' | 'refuse', reviewNote?: string) =>
  api.patch(`/leaves/${id}/status`, { status, reviewNote })
    .then(r => r.data as { request: LeaveRequest; shiftConflicts?: ShiftConflict[] });

export const deleteLeaveRequest = (id: string) =>
  api.delete(`/leaves/${id}`).then(r => r.data);
