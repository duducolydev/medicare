import { api } from './api';

// ── Types ─────────────────────────────────────────────────────────────────────

export type InsurerType   = 'assurance' | 'ipm' | 'mutuelle' | 'ong' | 'etat';
export type CoverageScope =
  | 'all' | 'consultation' | 'lab' | 'pharmacy'
  | 'hospitalisation' | 'bloc' | 'imagerie' | 'maternite' | 'other';

export type ClaimStatus      = 'draft' | 'submitted' | 'partial' | 'paid' | 'closed';
export type ClaimLineStatus  = 'pending' | 'accepted' | 'rejected';
export type SettlementMethod = 'bank_transfer' | 'check' | 'cash' | 'wave' | 'orange_money' | 'other';

export interface CoverageRule {
  lineType: CoverageScope;
  coverage: number;
  ceiling?: number;
}

export interface Insurer {
  _id:              string;
  name:             string;
  code:             string;
  type:             InsurerType;
  agreementNumber?: string;
  defaultCoverage:  number;
  rules:            CoverageRule[];
  contactName?:     string;
  phone?:           string;
  email?:           string;
  address?:         string;
  paymentTermDays:  number;
  validFrom?:       string;
  validUntil?:      string;
  isActive:         boolean;
  notes?:           string;
  createdAt:        string;
  /** Agrégats renvoyés par la liste */
  outstanding?:     number;
  openClaims?:      number;
  patientsCount?:   number;
}

export interface ClaimLine {
  invoice:          string;
  invoiceNumber:    string;
  patient:          string;
  patientName:      string;
  memberId?:        string;
  careDate:         string;
  amount:           number;
  status:           ClaimLineStatus;
  acceptedAmount?:  number;
  rejectionReason?: string;
}

export interface ClaimSettlement {
  date:       string;
  amount:     number;
  method:     SettlementMethod;
  reference?: string;
  notes?:     string;
}

export interface Claim {
  _id:           string;
  claimNumber:   string;
  insurer:       { _id: string; name: string; code: string; type: InsurerType; paymentTermDays?: number; agreementNumber?: string };
  periodFrom:    string;
  periodTo:      string;
  lines:         ClaimLine[];
  totalClaimed:  number;
  totalSettled:  number;
  totalRejected: number;
  status:        ClaimStatus;
  submittedAt?:  string;
  dueDate?:      string;
  settlements:   ClaimSettlement[];
  notes?:        string;
  createdBy?:    { _id: string; firstName: string; lastName: string };
  createdAt:     string;
}

export interface ClaimableInvoice {
  _id:           string;
  invoiceNumber: string;
  patientName:   string;
  memberId:      string;
  careDate:      string;
  subtotal:      number;
  patientShare:  number;
  amount:        number;
  coverage:      number;
}

export interface InsurerOutstanding {
  insurer:    { _id: string; name: string; code: string; type: InsurerType; paymentTermDays?: number };
  claimed:    number;
  settled:    number;
  balance:    number;
  claims:     number;
  oldestDays: number;
  overdue:    number;
}

export interface InsuranceStats {
  activeInsurers:    number;
  pendingAmount:     number;
  pendingCount:      number;
  coveredThisMonth:  number;
  openClaims:        number;
  claimedAmount:     number;
  settledAmount:     number;
  outstandingAmount: number;
  rejectedAmount:    number;
  overdueAmount:     number;
  byInsurer:         InsurerOutstanding[];
}

export interface CoverageSimulation {
  insurerAmount: number;
  patientAmount: number;
  effectiveRate: number;
  detail: { description: string; lineType: string; total: number; covered: number; rate: number; capped: boolean }[];
}

// ── Libellés ──────────────────────────────────────────────────────────────────

export const INSURER_TYPE_LABEL: Record<InsurerType, string> = {
  assurance: 'Assurance privée',
  ipm:       'IPM (institution de prévoyance maladie)',
  mutuelle:  'Mutuelle de santé',
  ong:       'ONG / organisme humanitaire',
  etat:      'Convention publique',
};

export const INSURER_TYPE_SHORT: Record<InsurerType, string> = {
  assurance: 'Assurance', ipm: 'IPM', mutuelle: 'Mutuelle', ong: 'ONG', etat: 'État',
};

export const COVERAGE_SCOPE_LABEL: Record<CoverageScope, string> = {
  all:             'Tous les actes',
  consultation:    'Consultations',
  lab:             'Laboratoire',
  pharmacy:        'Pharmacie',
  hospitalisation: 'Hospitalisation',
  bloc:            'Bloc opératoire',
  imagerie:        'Imagerie',
  maternite:       'Maternité',
  other:           'Autres actes',
};

export const CLAIM_STATUS_LABEL: Record<ClaimStatus, string> = {
  draft: 'Brouillon', submitted: 'Transmis', partial: 'Réglé en partie', paid: 'Réglé', closed: 'Clôturé',
};

export const CLAIM_STATUS_TONE: Record<ClaimStatus, 'neutral' | 'info' | 'warning' | 'success'> = {
  draft: 'neutral', submitted: 'info', partial: 'warning', paid: 'success', closed: 'neutral',
};

export const LINE_STATUS_LABEL: Record<ClaimLineStatus, string> = {
  pending: 'En attente', accepted: 'Accepté', rejected: 'Rejeté',
};

export const SETTLEMENT_METHOD_LABEL: Record<SettlementMethod, string> = {
  bank_transfer: 'Virement bancaire', check: 'Chèque', cash: 'Espèces',
  wave: 'Wave', orange_money: 'Orange Money', other: 'Autre',
};

/** Suivi du tiers payant porté par la facture. */
export const INSURANCE_STATUS_LABEL: Record<string, string> = {
  pending:  'À réclamer',
  claimed:  'Sur bordereau',
  settled:  'Réglée',
  rejected: 'Rejetée — à recouvrer',
};

/**
 * Taux applicable à un type d'acte, même règle que le backend
 * (`insurance.service.ts`) — sert aux estimations affichées avant
 * enregistrement ; le montant retenu reste celui calculé côté serveur.
 */
export function coverageFor(insurer: Insurer, lineType: string): { coverage: number; ceiling?: number } {
  const exact = insurer.rules?.find(r => r.lineType === lineType);
  if (exact) return { coverage: exact.coverage, ceiling: exact.ceiling };
  const all = insurer.rules?.find(r => r.lineType === 'all');
  if (all) return { coverage: all.coverage, ceiling: all.ceiling };
  return { coverage: insurer.defaultCoverage };
}

/** Estimation locale de la part assureur d'un ensemble de lignes. */
export function estimateCoverage(
  insurer: Insurer,
  lines: { type: string; totalPrice: number }[],
  patientCoverage?: number,
): { insurerAmount: number; patientAmount: number; effectiveRate: number } {
  let insurerAmount = 0, subtotal = 0;
  for (const l of lines) {
    const rule = coverageFor(insurer, l.type);
    const rate = insurer.rules?.length ? rule.coverage : (patientCoverage ?? rule.coverage);
    const raw  = Math.round((l.totalPrice * rate) / 100);
    insurerAmount += rule.ceiling != null ? Math.min(raw, rule.ceiling) : raw;
    subtotal      += l.totalPrice;
  }
  return {
    insurerAmount,
    patientAmount: Math.max(0, subtotal - insurerAmount),
    effectiveRate: subtotal > 0 ? Math.round((insurerAmount / subtotal) * 100) : 0,
  };
}

// ── Organismes ────────────────────────────────────────────────────────────────

export const getInsurers = (params: { search?: string; type?: string; active?: boolean } = {}) => {
  const q = new URLSearchParams();
  if (params.search) q.set('search', params.search);
  if (params.type)   q.set('type', params.type);
  if (params.active !== undefined) q.set('active', String(params.active));
  return api.get(`/insurance/insurers?${q.toString()}`).then(r => r.data as { insurers: Insurer[] });
};

export const getInsurerById = (id: string) =>
  api.get(`/insurance/insurers/${id}`).then(r => r.data as {
    insurer: Insurer; claims: Claim[]; pendingAmount: number; pendingCount: number; patientsCount: number;
  });

export type InsurerPayload = Partial<Omit<Insurer, '_id' | 'createdAt'>>;

export const createInsurer = (body: InsurerPayload) =>
  api.post('/insurance/insurers', body).then(r => r.data as { insurer: Insurer });

export const updateInsurer = (id: string, body: InsurerPayload) =>
  api.patch(`/insurance/insurers/${id}`, body).then(r => r.data as { insurer: Insurer });

export const deleteInsurer = (id: string) =>
  api.delete(`/insurance/insurers/${id}`)
    .then(r => r.data as { deleted?: boolean; deactivated?: boolean; message?: string; insurer?: Insurer });

export const getInsuranceStats = () =>
  api.get('/insurance/stats').then(r => r.data as InsuranceStats);

export const simulateCoverage = (body: { insurerId: string; lines: { description?: string; type: string; totalPrice: number }[]; patientCoverage?: number }) =>
  api.post('/insurance/simulate', body).then(r => r.data as CoverageSimulation);

// ── Bordereaux ────────────────────────────────────────────────────────────────

export const getClaims = (params: { insurer?: string; status?: string; dateFrom?: string; dateTo?: string; page?: number; limit?: number } = {}) => {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== '') q.set(k, String(v)); });
  return api.get(`/insurance/claims?${q.toString()}`)
    .then(r => r.data as { claims: Claim[]; total: number; page: number; totalPages: number });
};

export const getClaimable = (insurer: string, from?: string, to?: string) => {
  const q = new URLSearchParams({ insurer });
  if (from) q.set('from', from);
  if (to)   q.set('to', to);
  return api.get(`/insurance/claims/claimable?${q.toString()}`)
    .then(r => r.data as { invoices: ClaimableInvoice[]; total: number; from: string; to: string });
};

export const getClaimById = (id: string) =>
  api.get(`/insurance/claims/${id}`).then(r => r.data as { claim: Claim });

export const createClaim = (body: { insurerId: string; from?: string; to?: string; invoiceIds?: string[]; notes?: string }) =>
  api.post('/insurance/claims', body).then(r => r.data as { claim: Claim });

export const updateClaim = (id: string, body: { notes?: string; removeInvoiceId?: string }) =>
  api.patch(`/insurance/claims/${id}`, body).then(r => r.data as { claim: Claim });

export const submitClaim = (id: string) =>
  api.post(`/insurance/claims/${id}/submit`).then(r => r.data as { claim: Claim });

export const addSettlement = (id: string, body: {
  amount: number; date?: string; method?: SettlementMethod; reference?: string; notes?: string;
}) => api.post(`/insurance/claims/${id}/settlements`, body).then(r => r.data as { claim: Claim });

export const rejectClaimLine = (id: string, body: { invoiceId: string; reason: string; acceptedAmount?: number }) =>
  api.post(`/insurance/claims/${id}/reject`, body).then(r => r.data as { claim: Claim });

export const closeClaim = (id: string, reason?: string) =>
  api.post(`/insurance/claims/${id}/close`, { reason }).then(r => r.data as { claim: Claim });

export const deleteClaim = (id: string) =>
  api.delete(`/insurance/claims/${id}`).then(r => r.data as { deleted: boolean });

export const downloadClaimPdf = async (id: string, claimNumber: string): Promise<void> => {
  const response = await api.get(`/insurance/claims/${id}/pdf`, { responseType: 'blob' });
  const href = URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = href;
  a.download = `${claimNumber}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(href);
};
