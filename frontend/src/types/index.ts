export type UserRole = 'admin' | 'doctor' | 'patient' | 'staff';
export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';
export type Gender = 'M' | 'F' | 'other';
export type AppointmentStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'no-show';
export type AppointmentType = 'in-person' | 'teleconsultation';
export type PaymentStatus = 'pending' | 'paid' | 'reimbursed' | 'failed';
export type PaymentMethod = 'cash' | 'orange-money' | 'wave' | 'insurance' | 'card';
export type RecordType = 'consultation' | 'follow-up' | 'exam' | 'teleconsultation' | 'emergency';
export type RoleAction = 'view' | 'create' | 'edit' | 'delete' | 'export';

export interface RolePermission {
  module: string;
  actions: RoleAction[];
}

export interface StaffRole {
  _id: string;
  name: string;
  code: string;
  color: string;
  isSystem: boolean;
  description?: string;
  permissions: RolePermission[];
}

export interface DoctorAvailability {
  day: string;
  startTime: string;
  endTime: string;
  slotDuration: number;
  isAvailable: boolean;
}

export interface User {
  _id: string;
  email: string;
  role: UserRole;
  firstName: string;
  lastName: string;
  fullName: string;
  phone?: string;
  avatar?: string;
  isActive: boolean;
  mustChangePassword?: boolean;
  twoFactorEnabled?: boolean;
  lastLogin?: string;
  roleRef?: StaffRole;
  position?: string;
  driverLicense?: { number: string; category: string; expiryDate: string };
  createdAt?: string;
}

export interface Patient {
  _id: string;
  user: User;
  patientId: string;
  dateOfBirth: string;
  gender: Gender;
  bloodGroup?: BloodGroup;
  allergies: string[];
  chronicConditions: string[];
  /** `insurer` renvoie au referentiel Assurances ; `provider` garde le nom affiche. */
  insurance: { provider: string; memberId: string; coverage: number; expiryDate?: string; insurer?: string };
  address: { street?: string; city: string; region?: string; country: string };
  emergencyContact: { name: string; phone: string; relationship: string };
  isVip: boolean;
  doctors?: DoctorRef[];
  notes?: string;
  /** Présent uniquement si le patient est enregistré comme décédé. */
  deceased?: {
    date:   string;
    cause?: string;
    source?: 'urgences' | 'hospitalisation' | 'morgue' | 'manuel';
  };
  createdAt?: string;
}

export interface DoctorRef {
  _id: string;
  specialty: string;
  user: { _id: string; firstName: string; lastName: string };
}

export interface Doctor {
  _id: string;
  user: User;
  department: Department;
  specialty: string;
  bio?: string;
  experience: number;
  rating: number;
  ratingCount: number;
  consultationFee: number;
  teleconsultationFee?: number;
  licenseNumber?: string;
  availability?: DoctorAvailability[];
  isAvailableNow: boolean;
  createdAt?: string;
}

export interface Department {
  _id: string;
  name: string;
  code: string;
  icon: string;
  description?: string;
  capacity: number;
}

export interface Appointment {
  _id: string;
  patient: Patient;
  doctor: Doctor;
  department: Department;
  date: string;
  startTime: string;
  endTime: string;
  type: AppointmentType;
  status: AppointmentStatus;
  motif: string;
  fee: number;
  paymentStatus: PaymentStatus;
  paymentMethod?: PaymentMethod;
  notes?: string;
}

export interface Vitals {
  bloodPressure?: string;
  heartRate?: number;
  weight?: number;
  height?: number;
  temperature?: number;
  oxygenSaturation?: number;
  bloodGlucose?: number;
}

export interface Prescription {
  medication: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions?: string;
  remainingStock?: number;
}

export interface MedicalDocument {
  name: string;
  type: 'lab-result' | 'imaging' | 'prescription' | 'report' | 'other';
  url: string;
  uploadedAt: string;
}

export type DocType =
  | 'ordonnance' | 'analyse' | 'prescription'
  | 'imagerie' | 'rapport' | 'certificat' | 'compte-rendu' | 'autre';

export interface PatientDocument {
  _id: string;
  patient: string;
  uploadedBy: { _id: string; firstName: string; lastName: string; role: string };
  doctor?: string;
  type: DocType;
  title: string;
  description?: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  isGenerated: boolean;
  consultationId?: string;
  createdAt: string;
}

export interface MedicalRecord {
  _id: string;
  patient: Patient | string;
  doctor: {
    _id: string;
    specialty: string;
    user: { firstName: string; lastName: string };
  };
  appointment?: string;
  date: string;
  type: RecordType;
  vitals?: Vitals;
  chiefComplaint?: string;
  diagnosis?: string;
  treatment?: string;
  notes?: string;
  prescriptions: Prescription[];
  documents: MedicalDocument[];
  followUpDate?: string;
  isConfidential: boolean;
  createdAt?: string;
}

export interface AuthContextType {
  user:       User | null;
  token:      string | null;
  login:      (email: string, password: string) => Promise<{ role?: string; requiresTwoFactor?: boolean }>;
  verify2FA:  (code: string) => Promise<string>;
  logout:     () => Promise<void>;
  updateUser: (u: User) => void;
  isAuthenticated: boolean;
  isLoading:  boolean;
  hasPermission: (module: string, action: RoleAction) => boolean;
}

export interface ApiResponse<T> {
  data: T;
  message?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  totalPages: number;
}
