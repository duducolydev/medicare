import { api } from './api';

// ── Types ─────────────────────────────────────────────────────────────────────

export type InvoiceStatus   = 'draft' | 'sent' | 'paid' | 'cancelled';
export type PaymentMethod   = 'cash' | 'mobile_money' | 'insurance' | 'card' | 'autre';
export type InvoiceLineType = 'consultation' | 'lab' | 'pharmacy' | 'other';

export interface InvoiceLine {
  description: string;
  quantity:    number;
  unitPrice:   number;
  totalPrice:  number;
  type:        InvoiceLineType;
  reference?:  string;
}

export interface Invoice {
  _id:            string;
  invoiceNumber:  string;
  patient: {
    _id:  string;
    user: { firstName: string; lastName: string; email?: string; phone?: string };
    patientId?: string;
  };
  consultation?: string;
  labRequests:   string[];
  dispensings:   string[];
  lines:         InvoiceLine[];
  subtotal:      number;
  discount:      number;
  totalAmount:   number;
  status:             InvoiceStatus;
  paymentMethod?:     PaymentMethod;
  paidAt?:            string;
  sentAt?:            string;
  notes?:             string;
  insuranceProvider?: string;
  insuranceCoverage?: number;
  createdBy:          { _id: string; firstName: string; lastName: string; role: string };
  createdAt:     string;
}

export interface InvoiceStats {
  draft:         number;
  sent:          number;
  paid:          number;
  cancelled:     number;
  paidThisMonth: number;
}

export interface CreateInvoicePayload {
  patientId:       string;
  consultationId?: string;
  labRequestIds?:  string[];
  dispensingIds?:  string[];
  extraLines?:     Partial<InvoiceLine>[];
  discount?:          number;
  notes?:             string;
  insuranceProvider?: string;
  insuranceCoverage?: number;
}

// ── API ───────────────────────────────────────────────────────────────────────

export const getInvoices = (params: {
  patient?: string; status?: string; dateFrom?: string; dateTo?: string;
  search?: string; page?: number; limit?: number;
} = {}) => {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== '') q.set(k, String(v)); });
  return api.get(`/billing/invoices?${q.toString()}`).then(r => r.data as { invoices: Invoice[]; total: number; page: number; totalPages: number });
};

export const getInvoiceStats = () =>
  api.get('/billing/invoices/stats').then(r => r.data as InvoiceStats);

export const getInvoiceById = (id: string) =>
  api.get(`/billing/invoices/${id}`).then(r => r.data as { invoice: Invoice });

export const createInvoice = (data: CreateInvoicePayload) =>
  api.post('/billing/invoices', data).then(r => r.data as { invoice: Invoice });

export const updateInvoice = (id: string, data: { lines?: Partial<InvoiceLine>[]; discount?: number; notes?: string; insuranceProvider?: string; insuranceCoverage?: number; clearInsurance?: boolean }) =>
  api.patch(`/billing/invoices/${id}`, data).then(r => r.data as { invoice: Invoice });

export const sendInvoice = (id: string) =>
  api.post(`/billing/invoices/${id}/send`).then(r => r.data as { invoice: Invoice });

export const markAsPaid = (id: string, paymentMethod: PaymentMethod) =>
  api.post(`/billing/invoices/${id}/pay`, { paymentMethod }).then(r => r.data as { invoice: Invoice });

export const cancelInvoice = (id: string) =>
  api.delete(`/billing/invoices/${id}`).then(r => r.data as { invoice: Invoice });

export const getPatientInvoices = (patientId: string) =>
  api.get(`/billing/patient/${patientId}`).then(r => r.data as { invoices: Invoice[] });

export const downloadInvoicePdf = async (id: string, invoiceNumber: string): Promise<void> => {
  const response = await api.get(`/billing/invoices/${id}/pdf`, { responseType: 'blob' });
  const url = URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${invoiceNumber}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};
