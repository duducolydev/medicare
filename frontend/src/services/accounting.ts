import { api } from './api';

export type TransactionType   = 'income' | 'expense';
export type PaymentMethod     = 'cash' | 'bank_transfer' | 'check' | 'orange_money' | 'wave' | 'card'
                              | 'mobile_money' | 'insurance' | 'other';
/** Module ayant généré l'écriture ; absent pour une saisie manuelle. */
export type SourceModule      = 'facturation' | 'approvisionnement';
export type TransactionStatus = 'pending' | 'validated' | 'cancelled';

export interface Transaction {
  _id:               string;
  transactionNumber: string;
  type:              TransactionType;
  category:          string;
  description:       string;
  amount:            number;
  date:              string;
  paymentMethod:     PaymentMethod;
  reference?:        string;
  sourceModule?:     SourceModule;
  status:            TransactionStatus;
  notes?:            string;
  validatedBy?:      { _id: string; firstName: string; lastName: string };
  validatedAt?:      string;
  patient?:          { _id: string; patientId?: string; user: { firstName: string; lastName: string } };
  doctor?:           { _id: string; specialty: string; user: { firstName: string; lastName: string } };
  department?:       { _id: string; name: string; code: string };
  createdBy:         { _id: string; firstName: string; lastName: string };
  createdAt:         string;
}

export interface AccountingStats {
  incomeMonth:  number;
  expenseMonth: number;
  balance:      number;
  pendingCount: number;
}

export interface MonthlySummary {
  label:   string;
  income:  number;
  expense: number;
}

export const INCOME_CATEGORIES = [
  'Consultations', 'Actes chirurgicaux', 'Bloc opératoire', 'Hospitalisation',
  'Pharmacie', 'Laboratoire', 'Imagerie', 'Urgences',
  'Téléconsultation', 'Maternité', 'Autres recettes',
] as const;

export const EXPENSE_CATEGORIES = [
  'Salaires & charges', 'Médicaments & consommables', 'Équipements & matériel',
  'Maintenance', 'Loyer & charges', 'Eau & électricité',
  'Fournitures de bureau', 'Transport', 'Communication', 'Autres dépenses',
] as const;

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash:          'Espèces',
  bank_transfer: 'Virement bancaire',
  check:         'Chèque',
  orange_money:  'Orange Money',
  wave:          'Wave',
  card:          'Carte bancaire',
  mobile_money:  'Mobile Money',
  insurance:     'Assurance',
  other:         'Autre',
};

/** Moyens proposés à la saisie manuelle (les autres viennent d'un autre module). */
export const MANUAL_PAYMENT_METHODS: PaymentMethod[] = [
  'cash', 'bank_transfer', 'check', 'orange_money', 'wave', 'card',
];

export const SOURCE_MODULE_LABEL: Record<SourceModule, string> = {
  facturation:       'Facturation',
  approvisionnement: 'Approvisionnement',
};

export async function getStats(): Promise<AccountingStats> {
  const { data } = await api.get<AccountingStats>('/accounting/stats');
  return data;
}

export async function getSummary(): Promise<{ months: MonthlySummary[] }> {
  const { data } = await api.get('/accounting/summary');
  return data;
}

export async function getTransactions(params?: {
  type?: string; status?: string; category?: string; paymentMethod?: string;
  dateFrom?: string; dateTo?: string; patient?: string; doctor?: string; department?: string;
  page?: number; limit?: number;
}): Promise<{ transactions: Transaction[]; total: number; page: number; totalPages: number }> {
  const { data } = await api.get('/accounting', { params });
  return data;
}

export async function createTransaction(body: {
  type: TransactionType; category: string; description: string; amount: number;
  date: string; paymentMethod: PaymentMethod; reference?: string;
  status?: TransactionStatus; notes?: string;
  patient?: string; doctor?: string; department?: string;
}): Promise<Transaction> {
  const { data } = await api.post<{ transaction: Transaction }>('/accounting', body);
  return data.transaction;
}

export async function updateTransaction(id: string, body: Partial<{
  status: TransactionStatus; category: string; description: string; amount: number;
  date: string; paymentMethod: PaymentMethod; reference: string; notes: string; type: TransactionType;
  patient: string; doctor: string; department: string;
}>): Promise<Transaction> {
  const { data } = await api.patch<{ transaction: Transaction }>(`/accounting/${id}`, body);
  return data.transaction;
}

export async function deleteTransaction(id: string): Promise<void> {
  await api.delete(`/accounting/${id}`);
}
