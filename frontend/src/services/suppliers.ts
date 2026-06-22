import { api } from './api';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface Supplier {
  _id:          string;
  name:         string;
  contactName?: string;
  phone?:       string;
  email?:       string;
  address?:     string;
  notes?:       string;
  isActive:     boolean;
  createdAt:    string;
}

// ── Fournisseurs ──────────────────────────────────────────────────────────────

export const getSuppliers = (params?: { search?: string; includeInactive?: boolean }) =>
  api.get('/suppliers', { params }).then(r => r.data as { suppliers: Supplier[] });

export const createSupplier = (data: Partial<Supplier>) =>
  api.post('/suppliers', data).then(r => r.data as { supplier: Supplier });

export const updateSupplier = (id: string, data: Partial<Supplier>) =>
  api.patch(`/suppliers/${id}`, data).then(r => r.data as { supplier: Supplier });

export const deactivateSupplier = (id: string) =>
  api.delete(`/suppliers/${id}`).then(r => r.data);

export const permanentDeleteSupplier = (id: string) =>
  api.delete(`/suppliers/${id}/permanent`).then(r => r.data);
