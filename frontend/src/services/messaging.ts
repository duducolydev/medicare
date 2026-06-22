import { api } from './api';

export interface MsgUser {
  _id: string;
  firstName: string;
  lastName: string;
  avatar?: string;
  role: string;
  position?: string;
  email?: string;
}

export interface MsgMessage {
  _id: string;
  conversation: string;
  sender: MsgUser;
  content: string;
  type: 'text' | 'file' | 'system';
  readBy: { user: string; readAt: string }[];
  deleted: boolean;
  createdAt: string;
}

export interface MsgConversation {
  _id: string;
  type: 'direct' | 'group';
  name?: string;
  participants: MsgUser[];
  lastMessage?: { _id: string; content: string; sender: string; createdAt: string; deleted: boolean };
  lastActivity: string;
  unreadCount: number;
  createdAt: string;
}

// ── REST ──────────────────────────────────────────────────────────────────────

export const getConversations = () =>
  api.get<{ conversations: MsgConversation[] }>('/messages/conversations').then(r => r.data.conversations);

export const getOrCreateDirect = (targetUserId: string) =>
  api.post<{ conversation: MsgConversation }>('/messages/conversations', { targetUserId }).then(r => r.data.conversation);

export const createGroup = (name: string, participantIds: string[]) =>
  api.post<{ conversation: MsgConversation }>('/messages/conversations/group', { name, participantIds }).then(r => r.data.conversation);

export const getMessages = (conversationId: string, before?: string, limit = 50) =>
  api.get<{ messages: MsgMessage[] }>(`/messages/conversations/${conversationId}/messages`, {
    params: { before, limit },
  }).then(r => r.data.messages);

export const getUnreadCount = () =>
  api.get<{ unreadCount: number }>('/messages/unread-count').then(r => r.data.unreadCount);

export const getAvailableUsers = (q?: string) =>
  api.get<{ users: MsgUser[] }>('/messages/users', { params: { q } }).then(r => r.data.users);
