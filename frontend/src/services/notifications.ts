import { api } from './api';

export type NotifType =
  | 'emergency_new'
  | 'admission_request'
  | 'lab_result'
  | 'appointment_new'
  | 'appointment_cancelled'
  | 'invoice_sent'
  | 'invoice_paid'
  | 'stock_low'
  | 'stock_expiring'
  | 'transmission_urgent'
  | 'leave_requested'
  | 'leave_approved'
  | 'leave_rejected'
  | 'death_declared'
  | 'info';

export interface AppNotification {
  _id:       string;
  type:      NotifType;
  title:     string;
  message:   string;
  link?:     string;
  read:      boolean;
  createdAt: string;
}

export interface NotificationsResponse {
  notifications: AppNotification[];
  total:         number;
  page:          number;
  totalPages:    number;
  unreadCount:   number;
}

export const getNotifications = (params: { page?: number; limit?: number; unreadOnly?: boolean } = {}) => {
  const q = new URLSearchParams();
  if (params.page)        q.set('page',       String(params.page));
  if (params.limit)       q.set('limit',      String(params.limit));
  if (params.unreadOnly)  q.set('unreadOnly', 'true');
  return api.get<NotificationsResponse>(`/notifications?${q.toString()}`).then(r => r.data);
};

export const getUnreadCount = () =>
  api.get<{ count: number }>('/notifications/unread-count').then(r => r.data.count);

export const markRead = (id: string) =>
  api.patch(`/notifications/${id}/read`);

export const markAllRead = () =>
  api.patch('/notifications/read-all');
