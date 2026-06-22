import { api } from './api';

export interface SearchPatient {
  _id:        string;
  firstName:  string;
  lastName:   string;
  email:      string;
  phone?:     string;
  gender?:    string;
  bloodGroup?: string;
  isVip?:     boolean;
}

export interface SearchDoctor {
  _id:            string;
  firstName:      string;
  lastName:       string;
  specialty:      string;
  department?:    string;
  isAvailableNow?: boolean;
}

export interface SearchAppointment {
  _id:         string;
  date:        string;
  startTime:   string;
  type:        string;
  status:      string;
  motif:       string;
  patientName: string;
}

export interface SearchDrug {
  _id:       string;
  name:      string;
  brandName: string;
  form:      string;
  dosage:    string;
  category:  string;
}

export interface SearchInvoice {
  _id:           string;
  invoiceNumber: string;
  totalAmount:   number;
  status:        string;
  patientName:   string;
}

export interface SearchResults {
  patients:     SearchPatient[];
  doctors:      SearchDoctor[];
  appointments: SearchAppointment[];
  drugs:        SearchDrug[];
  invoices:     SearchInvoice[];
}

export const search = (q: string): Promise<SearchResults> =>
  api.get<SearchResults>(`/search?q=${encodeURIComponent(q)}`).then(r => r.data);
