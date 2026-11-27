import { api } from './api';

// ── Types ─────────────────────────────────────────────────────────────────────

export type DrugForm =
  | 'comprimé' | 'gélule'    | 'sirop'      | 'injectable'
  | 'pommade'  | 'suppositoire' | 'patch'    | 'collyre'
  | 'suspension' | 'autre';

export type DrugCategory =
  | 'antibiotique'     | 'antalgique'       | 'antihypertenseur'
  | 'antidiabétique'   | 'antipaludéen'     | 'cardiovasculaire'
  | 'neurologie'       | 'gynécologie'      | 'gastroenterologie'
  | 'respiratoire'     | 'autre';

export type MovementType      = 'entry' | 'dispensing' | 'adjustment' | 'expiry';
export type DispensingStatus  = 'completed' | 'cancelled';
export type StockStatus       = 'ok' | 'low' | 'out';

export interface Drug {
  _id:                  string;
  name:                 string;
  brandName?:           string;
  form:                 DrugForm;
  formLabel?:           string;
  dosage?:              string;
  unit:                 string;
  category:             DrugCategory;
  categoryLabel?:       string;
  description?:         string;
  requiresPrescription: boolean;
  alertThreshold:       number;
  defaultSalePrice:     number;
  isActive:             boolean;
}

export interface DrugWithStock extends Drug {
  currentStock:   number;
  batchCount:     number;
  earliestExpiry: string | null;
  stockStatus:    StockStatus;
}

export interface StockBatch {
  _id:             string;
  drug:            string | Drug;
  batchNumber:     string;
  expirationDate:  string;
  quantity:        number;
  initialQuantity: number;
  unitCostPrice:   number;
  unitSalePrice:   number;
  supplier?:       string;
  receivedAt:      string;
  receivedBy:      { _id: string; firstName: string; lastName: string };
  isActive:        boolean;
}

export interface DispensingItem {
  drug:       Drug;
  batch:      { _id: string; batchNumber: string; expirationDate: string };
  quantity:   number;
  unitPrice:  number;
  totalPrice: number;
}

export interface Dispensing {
  _id:              string;
  dispensingNumber: string;
  patient: {
    _id:  string;
    user: { firstName: string; lastName: string };
  };
  dispensedBy: { _id: string; firstName: string; lastName: string; role: string };
  consultation?: string;
  emergency?:    string;
  items:         DispensingItem[];
  totalAmount:   number;
  status:        DispensingStatus;
  notes?:        string;
  dispensedAt:   string;
  createdAt:     string;
}

export interface StockMovement {
  _id:         string;
  drug:        Drug;
  batch?:      { _id: string; batchNumber: string; expirationDate: string };
  type:        MovementType;
  quantity:    number;
  reason?:     string;
  reference?:  string;
  performedBy: { _id: string; firstName: string; lastName: string; role: string };
  createdAt:   string;
}

// ── Catalogue médicaments ─────────────────────────────────────────────────────

export const getDrugs = (params?: { search?: string; category?: string; includeInactive?: boolean }) =>
  api.get('/pharmacy/drugs', { params }).then(r => r.data as { drugs: Drug[] });

export const createDrug = (data: Partial<Drug>) =>
  api.post('/pharmacy/drugs', data).then(r => r.data as { drug: Drug });

export const updateDrug = (id: string, data: Partial<Drug>) =>
  api.patch(`/pharmacy/drugs/${id}`, data).then(r => r.data as { drug: Drug });

export const deactivateDrug = (id: string) =>
  api.delete(`/pharmacy/drugs/${id}`).then(r => r.data);

export const permanentDeleteDrug = (id: string) =>
  api.delete(`/pharmacy/drugs/${id}/permanent`).then(r => r.data);

// ── Stock ─────────────────────────────────────────────────────────────────────

export const getStock = (params?: { search?: string; category?: string; lowStock?: boolean }) =>
  api.get('/pharmacy/stock', { params }).then(r => r.data as { stock: DrugWithStock[] });

export const getBatchesForDrug = (drugId: string) =>
  api.get(`/pharmacy/stock/${drugId}/batches`).then(r => r.data as { batches: StockBatch[] });

export const addStock = (data: {
  drugId:         string;
  batchNumber:    string;
  expirationDate: string;
  quantity:       number;
  unitCostPrice:  number;
  unitSalePrice:  number;
  supplier?:      string;
}) => api.post('/pharmacy/stock', data).then(r => r.data as { batch: StockBatch });

export const getAlerts = () =>
  api.get('/pharmacy/alerts').then(r => r.data as { lowStock: DrugWithStock[]; expiringBatches: (StockBatch & { drug: Drug })[]; alertCount: number });

// ── Dispensations ─────────────────────────────────────────────────────────────

export interface DispensingListParams {
  patient?:  string;
  dateFrom?: string;
  dateTo?:   string;
  status?:   string;
  page?:     number;
  limit?:    number;
}

export const getDispensings = (params: DispensingListParams = {}) =>
  api.get('/pharmacy/dispensings', { params }).then(r => r.data as { dispensings: Dispensing[]; total: number; page: number; totalPages: number });

export const createDispensing = (data: {
  patientId:        string;
  items:            { drugId: string; quantity: number }[];
  consultationId?:  string;
  emergencyId?:     string;
  notes?:           string;
  /** Lignes d'ordonnance servies : elles seront marquées comme délivrées */
  prescriptionRefs?: { recordId: string; lineIndex: number }[];
}) => api.post('/pharmacy/dispensings', data).then(r => r.data as { dispensing: Dispensing });

// ── Ordonnances à délivrer ────────────────────────────────────────────────────

/** Ligne d'ordonnance reliée au catalogue et pas encore délivrée. */
export interface PendingPrescription {
  recordId:      string;
  lineIndex:     number;
  date:          string;
  doctorName:    string | null;
  medication:    string;
  dosage:        string;
  frequency:     string;
  duration:      string;
  instructions?: string;
  quantity:      number;
  drug:          { _id: string; name: string; form?: string; dosage?: string; unit?: string };
  availableStock: number;
}

export const getPendingPrescriptions = (patientId: string) =>
  api.get(`/pharmacy/prescriptions/${patientId}`)
     .then(r => r.data as { prescriptions: PendingPrescription[] });

export const getDispensingById = (id: string) =>
  api.get(`/pharmacy/dispensings/${id}`).then(r => r.data as { dispensing: Dispensing });

export const cancelDispensing = (id: string) =>
  api.delete(`/pharmacy/dispensings/${id}`).then(r => r.data);

// ── Historique patient ────────────────────────────────────────────────────────

export const getPatientDispensings = (patientId: string) =>
  api.get(`/pharmacy/patient/${patientId}`).then(r => r.data as { dispensings: Dispensing[] });

// ── Mouvements ────────────────────────────────────────────────────────────────

export const getMovements = (params: { drug?: string; type?: string; dateFrom?: string; dateTo?: string; page?: number; limit?: number } = {}) =>
  api.get('/pharmacy/movements', { params }).then(r => r.data as { movements: StockMovement[]; total: number; page: number; totalPages: number });
