import { api } from './api';

export type RoomType   = 'standard' | 'private' | 'icu' | 'maternity' | 'observation';
export type RoomStatus = 'available' | 'partial' | 'full' | 'maintenance' | 'reserved';
export type BedStatus  = 'available' | 'occupied' | 'reserved';

export interface Bed {
  number: string;
  status: BedStatus;
  currentAdmission?: {
    _id:     string;
    patient: { user: { firstName: string; lastName: string } };
  };
}

export interface Room {
  _id:        string;
  number:     string;
  department: { _id: string; name: string; code: string; floor?: string };
  floor?:     string;
  type:       RoomType;
  status:     RoomStatus;
  beds:       Bed[];
  notes?:     string;
  /** Tarif journalier du séjour (0 = non facturé) */
  dailyRate:  number;
  createdAt:  string;
}

export interface RoomStats {
  total:         number;
  available:     number;
  partial:       number;
  full:          number;
  maintenance:   number;
  reserved:      number;
  totalBeds:     number;
  availableBeds: number;
  occupiedBeds:  number;
  reservedBeds:  number;
}

export interface CreateRoomPayload {
  number:     string;
  department: string;
  floor?:     string;
  type?:      RoomType;
  totalBeds?: number;
  notes?:     string;
  dailyRate?: number;
}

export interface UpdateRoomPayload {
  number?:    string;
  floor?:     string;
  type?:      RoomType;
  status?:    RoomStatus;
  totalBeds?: number;
  notes?:     string;
  dailyRate?: number;
}

export const getRooms = (params?: Record<string, unknown>) =>
  api.get('/rooms', { params }).then(r => r.data as { rooms: Room[]; stats: RoomStats });

export const getAvailableRooms = (department?: string) =>
  api.get('/rooms/available', { params: department ? { department } : {} })
    .then(r => r.data as { rooms: Room[] });

export const createRoom = (payload: CreateRoomPayload) =>
  api.post('/rooms', payload).then(r => r.data as { room: Room });

export const updateRoom = (id: string, payload: UpdateRoomPayload) =>
  api.patch(`/rooms/${id}`, payload).then(r => r.data as { room: Room });

export const deleteRoom = (id: string) =>
  api.delete(`/rooms/${id}`).then(r => r.data);
