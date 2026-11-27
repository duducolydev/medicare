import { api } from './api';

export type PregnancyStatus = 'active' | 'delivered' | 'lost' | 'transferred';
export type RiskLevel       = 'low' | 'medium' | 'high';
export type DeliveryType    = 'vaginal' | 'cesarean' | 'forceps' | 'vacuum';
export type DeliveryStatus  = 'in-progress' | 'completed';

export interface Pregnancy {
  _id:             string;
  pregnancyNumber: string;
  patient:         { _id: string; patientId: string; bloodGroup?: string; user: { firstName: string; lastName: string } };
  ddr:             string;
  dpa:             string;
  gravida:         number;
  para:            number;
  bloodGroup?:     string;
  riskLevel:       RiskLevel;
  riskNotes?:      string;
  status:          PregnancyStatus;
  assignedDoctor?: { _id: string; specialty: string; user: { firstName: string; lastName: string } };
  cpnCount:        number;
  notes?:          string;
  createdAt:       string;
}

export interface Delivery {
  _id:            string;
  deliveryNumber: string;
  pregnancy:      { _id: string; pregnancyNumber: string; ddr: string; dpa: string; gravida: number; para: number };
  patient:        { _id: string; patientId: string; user: { firstName: string; lastName: string } };
  deliveryDate:   string;
  deliveryType:   DeliveryType;
  status:         DeliveryStatus;
  babyGender?:    'male' | 'female';
  babyWeight?:    number;
  babyHeight?:    number;
  apgar1?:        number;
  apgar5?:        number;
  complications?: string;
  doctor:         { _id: string; specialty: string; user: { firstName: string; lastName: string } };
  notes?:         string;
  fee:            number;
  createdAt:      string;
}

export interface MaterniteStats {
  activePregnancies: number;
  highRisk:          number;
  deliveriesMonth:   number;
  inProgress:        number;
}

export async function getStats(): Promise<MaterniteStats> {
  const { data } = await api.get<MaterniteStats>('/maternite/stats');
  return data;
}

export async function getPregnancies(params?: { status?: string }): Promise<{ pregnancies: Pregnancy[] }> {
  const { data } = await api.get('/maternite/pregnancies', { params });
  return data;
}

export async function createPregnancy(body: {
  patient: string; ddr: string; dpa: string; gravida: number; para: number;
  bloodGroup?: string; riskLevel: RiskLevel; riskNotes?: string;
  assignedDoctor?: string; cpnCount?: number; notes?: string;
}): Promise<Pregnancy> {
  const { data } = await api.post<{ pregnancy: Pregnancy }>('/maternite/pregnancies', body);
  return data.pregnancy;
}

export async function updatePregnancy(id: string, body: Partial<{
  status: PregnancyStatus; riskLevel: RiskLevel; riskNotes: string;
  cpnCount: number; notes: string; assignedDoctor: string;
  ddr: string; dpa: string; gravida: number; para: number; bloodGroup: string;
}>): Promise<Pregnancy> {
  const { data } = await api.patch<{ pregnancy: Pregnancy }>(`/maternite/pregnancies/${id}`, body);
  return data.pregnancy;
}

export async function getDeliveries(params?: { status?: string; patient?: string }): Promise<{ deliveries: Delivery[] }> {
  const { data } = await api.get('/maternite/deliveries', { params });
  return data;
}

export async function createDelivery(body: {
  pregnancy: string; patient: string; deliveryDate: string;
  deliveryType: DeliveryType; status: DeliveryStatus; doctor: string;
  babyGender?: string; babyWeight?: number; babyHeight?: number;
  apgar1?: number; apgar5?: number; complications?: string; notes?: string; fee?: number;
}): Promise<Delivery> {
  const { data } = await api.post<{ delivery: Delivery }>('/maternite/deliveries', body);
  return data.delivery;
}

export async function updateDelivery(id: string, body: Partial<{
  status: DeliveryStatus; deliveryType: DeliveryType; deliveryDate: string;
  babyGender: string; babyWeight: number; babyHeight: number;
  apgar1: number; apgar5: number; complications: string; notes: string; doctor: string; fee: number;
}>): Promise<Delivery> {
  const { data } = await api.patch<{ delivery: Delivery }>(`/maternite/deliveries/${id}`, body);
  return data.delivery;
}
