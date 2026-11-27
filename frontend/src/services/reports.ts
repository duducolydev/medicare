import { api } from './api';

// ── Types ─────────────────────────────────────────────────────────────────────

export type ReportType =
  | 'activite' | 'recettes' | 'tiers-payant' | 'hospitalisation'
  | 'consultations' | 'pharmacie' | 'laboratoire' | 'patients';

export type CellFormat = 'text' | 'count' | 'currency' | 'percent' | 'days';

export interface ReportTemplate {
  type:        ReportType;
  label:       string;
  description: string;
  module?:     string;
  filters:     ('department' | 'doctor')[];
}

export interface ReportKpi   { label: string; value: number; unit?: CellFormat; hint?: string }
export interface ReportColumn { key: string; label: string; format?: CellFormat }

export interface ReportSection {
  title:       string;
  columns:     ReportColumn[];
  rows:        Record<string, unknown>[];
  totals?:     Record<string, unknown>;
  emptyLabel?: string;
}

export interface ReportPayload {
  kpis:     ReportKpi[];
  sections: ReportSection[];
}

export interface ReportPreview {
  type:       ReportType;
  title:      string;
  periodFrom: string;
  periodTo:   string;
  filters:    Record<string, string>;
  payload:    ReportPayload;
}

export interface Report {
  _id:          string;
  reportNumber: string;
  type:         ReportType;
  title:        string;
  periodFrom:   string;
  periodTo:     string;
  filters?:     Record<string, string>;
  /** Absent de la liste (allégée), présent au détail */
  payload?:     ReportPayload;
  scheduled:    boolean;
  notes?:       string;
  generatedBy?: { _id: string; firstName: string; lastName: string };
  generatedAt:  string;
}

export const REPORT_ICON: Record<ReportType, string> = {
  activite: 'activity', recettes: 'wallet', 'tiers-payant': 'shield',
  hospitalisation: 'building', consultations: 'stethoscope',
  pharmacie: 'pill', laboratoire: 'flask', patients: 'users',
};

export const REPORT_COLOR: Record<ReportType, string> = {
  activite: 'var(--primary-600)', recettes: '#16a34a', 'tiers-payant': '#0D9488',
  hospitalisation: '#7C3AED', consultations: '#2563EB',
  pharmacie: '#059669', laboratoire: '#0891B2', patients: '#D97706',
};

/** Périodes proposées en un clic, bornées aux dates réelles. */
export function presetRange(preset: 'mois' | 'mois-dernier' | 'trimestre' | 'annee'): { from: string; to: string } {
  const now  = new Date();
  const iso  = (d: Date) => d.toISOString().slice(0, 10);
  switch (preset) {
    case 'mois-dernier': {
      const from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const to   = new Date(now.getFullYear(), now.getMonth(), 0);
      return { from: iso(from), to: iso(to) };
    }
    case 'trimestre': {
      const q    = Math.floor(now.getMonth() / 3);
      const from = new Date(now.getFullYear(), q * 3, 1);
      return { from: iso(from), to: iso(now) };
    }
    case 'annee':
      return { from: iso(new Date(now.getFullYear(), 0, 1)), to: iso(now) };
    default:
      return { from: iso(new Date(now.getFullYear(), now.getMonth(), 1)), to: iso(now) };
  }
}

/** Mise en forme d'une cellule selon le format annoncé par la colonne. */
export function formatCell(value: unknown, format: CellFormat | undefined, cur: string): string {
  if (value == null || value === '') return '—';
  const n = Number(value);
  if (format === 'currency') return `${new Intl.NumberFormat('fr-FR').format(Math.round(n || 0))} ${cur}`;
  if (format === 'percent')  return `${Math.round(n || 0)} %`;
  if (format === 'days')     return `${n || 0} j`;
  if (format === 'count')    return new Intl.NumberFormat('fr-FR').format(n || 0);
  return String(value);
}

// ── API ───────────────────────────────────────────────────────────────────────

export const getTemplates = () =>
  api.get('/reports/templates').then(r => r.data as { templates: ReportTemplate[] });

export const previewReport = (body: {
  type: ReportType; from: string; to: string; department?: string; doctor?: string;
}) => api.post('/reports/preview', body).then(r => r.data as ReportPreview);

export const createReport = (body: {
  type: ReportType; from: string; to: string; department?: string; doctor?: string;
  title?: string; notes?: string;
}) => api.post('/reports', body).then(r => r.data as { report: Report });

export const getReports = (params: { type?: string; scheduled?: boolean; page?: number; limit?: number } = {}) => {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== '') q.set(k, String(v)); });
  return api.get(`/reports?${q.toString()}`)
    .then(r => r.data as { reports: Report[]; total: number; page: number; totalPages: number });
};

export const getReportById = (id: string) =>
  api.get(`/reports/${id}`).then(r => r.data as { report: Report });

export const deleteReport = (id: string) =>
  api.delete(`/reports/${id}`).then(r => r.data as { deleted: boolean });

async function download(url: string, filename: string, mime: string): Promise<void> {
  const response = await api.get(url, { responseType: 'blob' });
  const href = URL.createObjectURL(new Blob([response.data], { type: mime }));
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(href);
}

export const downloadReportPdf = (id: string, reportNumber: string) =>
  download(`/reports/${id}/pdf`, `${reportNumber}.pdf`, 'application/pdf');

export const downloadReportCsv = (id: string, reportNumber: string) =>
  download(`/reports/${id}/csv`, `${reportNumber}.csv`, 'text/csv');
