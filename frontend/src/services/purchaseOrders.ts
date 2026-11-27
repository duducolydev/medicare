import { api } from './api';
import { Supplier } from './suppliers';
import { SupplyItem } from './supply';

// ── Types ─────────────────────────────────────────────────────────────────────

export type PurchaseOrderStatus = 'draft' | 'sent' | 'partially_received' | 'received' | 'cancelled';

/** Nature de l'article commandé : consommable ou médicament du catalogue Pharmacie. */
export type PurchaseItemKind = 'supply' | 'drug';

/** Article commandable, qu'il vienne de l'Approvisionnement ou de la Pharmacie. */
export interface OrderableItem {
  _id:       string;
  name:      string;
  unit?:     string;
  reference?: string;
  category?: string;
  /** Médicaments uniquement */
  dosage?:   string;
  form?:     string;
  brandName?: string;
  defaultSalePrice?: number;
  itemKind?: PurchaseItemKind;
}

export interface PurchaseOrderItem {
  item:             OrderableItem | SupplyItem;
  itemKind:         PurchaseItemKind;
  quantityOrdered:  number;
  quantityReceived: number;
  unitPrice:        number;
}

/** Ligne de réception. Les champs de lot ne concernent que les médicaments. */
export interface ReceiveLine {
  itemId:           string;
  quantityReceived: number;
  batchNumber?:     string;
  expirationDate?:  string;
  unitSalePrice?:   number;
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
  items:         { itemId: string; itemKind?: PurchaseItemKind; quantityOrdered: number; unitPrice: number }[];
  expectedDate?: string;
  notes?:        string;
}) => api.post('/purchase-orders', data).then(r => r.data as { order: PurchaseOrder });

export const updatePurchaseOrder = (id: string, data: {
  supplierId?:   string;
  items?:        { itemId: string; itemKind?: PurchaseItemKind; quantityOrdered: number; unitPrice: number }[];
  expectedDate?: string;
  notes?:        string;
}) => api.patch(`/purchase-orders/${id}`, data).then(r => r.data as { order: PurchaseOrder });

export const sendPurchaseOrder = (id: string) =>
  api.post(`/purchase-orders/${id}/send`).then(r => r.data as { order: PurchaseOrder });

export const receivePurchaseOrder = (id: string, items: ReceiveLine[]) =>
  api.post(`/purchase-orders/${id}/receive`, { items }).then(r => r.data as { order: PurchaseOrder });

export const cancelPurchaseOrder = (id: string) =>
  api.post(`/purchase-orders/${id}/cancel`).then(r => r.data as { order: PurchaseOrder });

export const deletePurchaseOrder = (id: string) =>
  api.delete(`/purchase-orders/${id}`).then(r => r.data);
