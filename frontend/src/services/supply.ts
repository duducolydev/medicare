import { api } from './api';

// ── Types ─────────────────────────────────────────────────────────────────────

export type SupplyCategory = 'consommable_medical' | 'materiel' | 'fourniture_bureau' | 'linge_hygiene' | 'autre';
export type SupplyMovementType = 'entry' | 'exit' | 'adjustment';
export type StockStatus = 'ok' | 'low' | 'out';

export interface SupplyItem {
  _id:            string;
  name:           string;
  reference?:     string;
  category:       SupplyCategory;
  unit:           string;
  description?:   string;
  alertThreshold: number;
  currentStock:   number;
  unitCostPrice?: number;
  isActive:       boolean;
  stockStatus?:   StockStatus;
}

export interface SupplyMovement {
  _id:         string;
  item:        SupplyItem;
  type:        SupplyMovementType;
  quantity:    number;
  reason?:     string;
  reference?:  string;
  performedBy: { _id: string; firstName: string; lastName: string; role: string };
  createdAt:   string;
}

// ── Catalogue / Stock ─────────────────────────────────────────────────────────

export const getSupplyItems = (params?: { search?: string; category?: string; includeInactive?: boolean; lowStock?: boolean }) =>
  api.get('/supply/items', { params }).then(r => r.data as { items: SupplyItem[] });

export const createSupplyItem = (data: Partial<SupplyItem>) =>
  api.post('/supply/items', data).then(r => r.data as { item: SupplyItem });

export const updateSupplyItem = (id: string, data: Partial<SupplyItem>) =>
  api.patch(`/supply/items/${id}`, data).then(r => r.data as { item: SupplyItem });

export const deactivateSupplyItem = (id: string) =>
  api.delete(`/supply/items/${id}`).then(r => r.data);

export const permanentDeleteSupplyItem = (id: string) =>
  api.delete(`/supply/items/${id}/permanent`).then(r => r.data);

export const adjustStock = (id: string, data: { quantity: number; type?: SupplyMovementType; reason?: string }) =>
  api.post(`/supply/items/${id}/adjust`, data).then(r => r.data as { item: SupplyItem; movement: SupplyMovement });

export const getAlerts = () =>
  api.get('/supply/alerts').then(r => r.data as { lowStock: SupplyItem[]; alertCount: number });

// ── Mouvements ────────────────────────────────────────────────────────────────

export const getMovements = (params: { item?: string; type?: string; dateFrom?: string; dateTo?: string; page?: number; limit?: number } = {}) =>
  api.get('/supply/movements', { params }).then(r => r.data as { movements: SupplyMovement[]; total: number; page: number; totalPages: number });
