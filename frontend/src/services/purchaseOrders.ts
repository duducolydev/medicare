import { api } from './api';
import { Supplier } from './suppliers';
import { SupplyItem } from './supply';

// ── Types ─────────────────────────────────────────────────────────────────────

export type PurchaseOrderStatus = 'draft' | 'sent' | 'partially_received' | 'received' | 'cancelled';

export interface PurchaseOrderItem {
  item:             SupplyItem;
  quantityOrdered:  number;
  quantityReceived: number;
  unitPrice:        number;
}

export interface PurchaseOrder {
  _id:           string;
  orderNumber:   string;
  supplier:      Supplier;
  items:         PurchaseOrderItem[];
  status:        PurchaseOrderStatus;
  totalAmount:   number;
  orderDate:     string;
  expectedDate?: string;
  receivedDate?: string;
  notes?:        string;
  createdBy:     { _id: string; firstName: string; lastName: string; role: string };
  createdAt:     string;
}

// ── Commandes ─────────────────────────────────────────────────────────────────

export interface PurchaseOrderListParams {
  status?:   string;
  supplier?: string;
  search?:   string;
  page?:     number;
  limit?:    number;
}

export const getPurchaseOrders = (params: PurchaseOrderListParams = {}) =>
  api.get('/purchase-orders', { params }).then(r => r.data as { orders: PurchaseOrder[]; total: number; page: number; totalPages: number });

export const getPurchaseOrderById = (id: string) =>
  api.get(`/purchase-orders/${id}`).then(r => r.data as { order: PurchaseOrder });

export const createPurchaseOrder = (data: {
  supplierId:    string;
  items:         { itemId: string; quantityOrdered: number; unitPrice: number }[];
  expectedDate?: string;
  notes?:        string;
}) => api.post('/purchase-orders', data).then(r => r.data as { order: PurchaseOrder });

export const updatePurchaseOrder = (id: string, data: {
  supplierId?:   string;
  items?:        { itemId: string; quantityOrdered: number; unitPrice: number }[];
  expectedDate?: string;
  notes?:        string;
}) => api.patch(`/purchase-orders/${id}`, data).then(r => r.data as { order: PurchaseOrder });

export const sendPurchaseOrder = (id: string) =>
  api.post(`/purchase-orders/${id}/send`).then(r => r.data as { order: PurchaseOrder });

export const receivePurchaseOrder = (id: string, items: { itemId: string; quantityReceived: number }[]) =>
  api.post(`/purchase-orders/${id}/receive`, { items }).then(r => r.data as { order: PurchaseOrder });

export const cancelPurchaseOrder = (id: string) =>
  api.post(`/purchase-orders/${id}/cancel`).then(r => r.data as { order: PurchaseOrder });

export const deletePurchaseOrder = (id: string) =>
  api.delete(`/purchase-orders/${id}`).then(r => r.data);
