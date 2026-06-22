import { api } from './api';

export type Period = '7d' | '30d' | '90d' | '1y';

export interface KpiValue {
  current:  number;
  previous: number;
  delta:    number | null;
}

export interface AnalyticsData {
  kpis: {
    revenue:       KpiValue;
    patients:      KpiValue;
    appointments:  KpiValue;
    consultations: KpiValue;
  };
  totals: {
    patients:        number;
    revenue:         number;
    pendingInvoices: number;
  };
  revenueByMonth:   { month: string; amount: number }[];
  activityByMonth:  { month: string; appointments: number; consultations: number }[];
  paymentMethods:   { _id: string; count: number; amount: number }[];
  consultTypes:     { _id: string; count: number }[];
  patientsByGender: { _id: string; count: number }[];
  emergencyByTriage:{ _id: number; count: number }[];
  labByStatus:      { _id: string; count: number }[];
  invoiceStatuses:  { _id: string; count: number }[];
  topDoctors:       { name: string; specialty: string; consultations: number; rating: { avg: number; count: number } | null }[];
  newPatientsRaw:   { _id: string; count: number }[];
}

export const getAnalytics = (period: Period = '30d') =>
  api.get<AnalyticsData>(`/analytics?period=${period}`).then(r => r.data);
