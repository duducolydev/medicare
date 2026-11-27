import { api } from './api';

// ── Types ─────────────────────────────────────────────────────────────────────

export type PaymentMethod =
  | 'cash' | 'wave' | 'orange_money' | 'free_money'
  | 'card' | 'bank_transfer' | 'check' | 'insurance' | 'other';

export type PaymentStatus     = 'completed' | 'refunded' | 'cancelled';
export type CashSessionStatus = 'open' | 'closed';
export type CashMovementType  = 'in' | 'out';

interface UserRef    { _id: string; firstName: string; lastName: string; role?: string }
interface PatientRef { _id: string; patientId?: string; user: { firstName: string; lastName: string; email?: string; phone?: string } }

export interface Payment {
  _id:           string;
  receiptNumber: string;
  invoice?:      { _id: string; invoiceNumber: string; totalAmount: number; amountPaid?: number; status: string };
  patient:       PatientRef;
  amount:        number;
  method:        PaymentMethod;
  reference?:    string;
  payerName?:    string;
  session?:      { _id: string; sessionNumber: string; status: CashSessionStatus };
  status:        PaymentStatus;
  paidAt:        string;
  notes?:        string;
  refundedAmount?: number;
  refundedAt?:     string;
  refundReason?:   string;
  receivedBy:      UserRef;
  createdAt:       string;
}

export interface PaymentStats {
  collectedToday:   number;
  countToday:       number;
  collectedMonth:   number;
  refundedToday:    number;
  refundCount:      number;
  outstanding:      number;
  outstandingCount: number;
  byMethod:         { method: PaymentMethod; total: number; count: number }[];
  sessionOpen:      boolean;
}

export interface OutstandingInvoice {
  _id:             string;
  invoiceNumber:   string;
  patient:         PatientRef;
  patientName:     string;
  totalAmount:     number;
  amountPaid:      number;
  balance:         number;
  status:          string;
  createdAt:       string;
  daysOutstanding: number;
}

export interface OutstandingReport {
  invoices: OutstandingInvoice[];
  total:    number;
  count:    number;
  buckets:  { d0_30: number; d31_60: number; d61_90: number; d90plus: number };
}

export interface CashMovement {
  type:   CashMovementType;
  amount: number;
  reason: string;
  at:     string;
  by:     UserRef;
}

export interface CashSession {
  _id:           string;
  sessionNumber: string;
  cashier:       UserRef;
  status:        CashSessionStatus;
  openedAt:      string;
  openingFloat:  number;
  movements:     CashMovement[];
  closedAt?:     string;
  countedCash?:  number;
  variance?:     number;
  closingNotes?: string;
  closedBy?:     UserRef;
  /** Totaux recalculés par le backend à chaque lecture */
  cashCollected:    number;
  cashRefunded:     number;
  movementsBalance: number;
  expectedCash:     number;
}

// ── Libellés ──────────────────────────────────────────────────────────────────

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  cash:          'Espèces',
  wave:          'Wave',
  orange_money:  'Orange Money',
  free_money:    'Free Money',
  card:          'Carte bancaire',
  bank_transfer: 'Virement bancaire',
  check:         'Chèque',
  insurance:     'Assurance',
  other:         'Autre',
};

export const METHOD_ICON: Record<PaymentMethod, string> = {
  cash: 'wallet', wave: 'phone', orange_money: 'phone', free_money: 'phone',
  card: 'id-card', bank_transfer: 'building', check: 'file-text',
  insurance: 'shield', other: 'coins',
};

/** Couleur par moyen — réutilisée dans les puces et le graphe de répartition. */
export const METHOD_COLOR: Record<PaymentMethod, string> = {
  cash: '#16a34a', wave: '#1DA1F2', orange_money: '#F97316', free_money: '#7C3AED',
  card: '#2563EB', bank_transfer: '#0891B2', check: '#64748B',
  insurance: '#0D9488', other: '#6B7280',
};

/** Moyens proposés au guichet, dans l'ordre d'usage réel au Sénégal. */
export const COUNTER_METHODS: PaymentMethod[] = [
  'cash', 'wave', 'orange_money', 'free_money', 'card', 'bank_transfer', 'check', 'insurance', 'other',
];

/** Moyens exigeant une référence de transaction. */
export const METHODS_WITH_REFERENCE: PaymentMethod[] = [
  'wave', 'orange_money', 'free_money', 'card', 'bank_transfer', 'check', 'insurance',
];

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  completed: 'Encaissé', refunded: 'Remboursé', cancelled: 'Annulé',
};

// ── Encaissements ─────────────────────────────────────────────────────────────

export const getPayments = (params: {
  patient?: string; invoice?: string; method?: string; status?: string; session?: string;
  dateFrom?: string; dateTo?: string; search?: string; page?: number; limit?: number;
} = {}) => {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== '') q.set(k, String(v)); });
  return api.get(`/payments?${q.toString()}`)
    .then(r => r.data as { payments: Payment[]; total: number; page: number; totalPages: number });
};

export const getPaymentStats = () =>
  api.get('/payments/stats').then(r => r.data as PaymentStats);

export const getOutstanding = (params: { patient?: string; search?: string } = {}) => {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== '') q.set(k, String(v)); });
  return api.get(`/payments/outstanding?${q.toString()}`).then(r => r.data as OutstandingReport);
};

export const createPayment = (body: {
  invoiceId?: string; patientId?: string; amount: number; method: PaymentMethod;
  reference?: string; payerName?: string; notes?: string; paidAt?: string;
}) => api.post('/payments', body).then(r => r.data as { payment: Payment; invoice: any });

export const refundPayment = (id: string, body: { amount?: number; reason: string }) =>
  api.post(`/payments/${id}/refund`, body).then(r => r.data as { payment: Payment; invoice: any });

export const getInvoicePayments = (invoiceId: string) =>
  api.get(`/payments/invoice/${invoiceId}`)
    .then(r => r.data as { payments: Payment[]; paid: number; balance: number; invoice: any });

// ── Sessions de caisse ────────────────────────────────────────────────────────

export const getCurrentSession = () =>
  api.get('/payments/cash-sessions/current').then(r => r.data as { session: CashSession | null });

export const getSessions = (params: {
  cashier?: string; status?: string; dateFrom?: string; dateTo?: string; page?: number; limit?: number;
} = {}) => {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== '') q.set(k, String(v)); });
  return api.get(`/payments/cash-sessions?${q.toString()}`)
    .then(r => r.data as { sessions: CashSession[]; total: number; page: number; totalPages: number });
};

export const getSession = (id: string) =>
  api.get(`/payments/cash-sessions/${id}`).then(r => r.data as { session: CashSession; payments: Payment[] });

export const openCashSession = (openingFloat: number) =>
  api.post('/payments/cash-sessions/open', { openingFloat }).then(r => r.data as { session: CashSession });

export const addCashMovement = (id: string, body: { type: CashMovementType; amount: number; reason: string }) =>
  api.post(`/payments/cash-sessions/${id}/movements`, body).then(r => r.data as { session: CashSession });

export const closeCashSession = (id: string, body: { countedCash: number; notes?: string }) =>
  api.post(`/payments/cash-sessions/${id}/close`, body).then(r => r.data as { session: CashSession });

// ── Documents ─────────────────────────────────────────────────────────────────

async function downloadPdf(url: string, filename: string): Promise<void> {
  const response = await api.get(url, { responseType: 'blob' });
  const href = URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(href);
}

export const downloadReceipt = (id: string, receiptNumber: string) =>
  downloadPdf(`/payments/${id}/receipt`, `${receiptNumber}.pdf`);

export const downloadSessionReport = (id: string, sessionNumber: string) =>
  downloadPdf(`/payments/cash-sessions/${id}/report`, `${sessionNumber}.pdf`);
