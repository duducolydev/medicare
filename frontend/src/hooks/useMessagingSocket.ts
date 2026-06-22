import { useEffect, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { MsgMessage, MsgConversation } from '../services/messaging';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

export interface SocketCallbacks {
  onNewMessage?: (conversationId: string, message: MsgMessage) => void;
  onConversationUpdated?: (conversation: MsgConversation) => void;
  onMessagesRead?: (conversationId: string, userId: string) => void;
  onUserTyping?: (conversationId: string, userId: string, userInfo: { firstName: string; lastName: string }) => void;
  onUserStoppedTyping?: (conversationId: string, userId: string) => void;
}

export function useMessagingSocket(token: string | null, callbacks: SocketCallbacks) {
  const socketRef = useRef<Socket | null>(null);
  const cbRef     = useRef(callbacks);
  cbRef.current   = callbacks;

  useEffect(() => {
    if (!token) return;

    const socket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1000,
    });
    socketRef.current = socket;

    socket.on('new_message', ({ conversationId, message }: { conversationId: string; message: MsgMessage }) => {
      cbRef.current.onNewMessage?.(conversationId, message);
    });
    socket.on('conversation_updated', ({ conversation }: { conversation: MsgConversation }) => {
      cbRef.current.onConversationUpdated?.(conversation);
    });
    socket.on('messages_read', ({ conversationId, userId }: { conversationId: string; userId: string }) => {
      cbRef.current.onMessagesRead?.(conversationId, userId);
    });
    socket.on('user_typing', ({ conversationId, userId, userInfo }: { conversationId: string; userId: string; userInfo: { firstName: string; lastName: string } }) => {
      cbRef.current.onUserTyping?.(conversationId, userId, userInfo);
    });
    socket.on('user_stopped_typing', ({ conversationId, userId }: { conversationId: string; userId: string }) => {
      cbRef.current.onUserStoppedTyping?.(conversationId, userId);
    });

    return () => { socket.disconnect(); socketRef.current = null; };
  }, [token]);

  const sendMessage = useCallback((conversationId: string, content: string) =>
    new Promise<MsgMessage | null>((resolve) => {
      socketRef.current?.emit('send_message', { conversationId, content },
        (res: { message?: MsgMessage; error?: string }) => resolve(res.message ?? null));
    }), []);

  const markRead = useCallback((conversationId: string) => {
    socketRef.current?.emit('mark_read', { conversationId });
  }, []);

  const emitTypingStart = useCallback((conversationId: string) => {
    socketRef.current?.emit('typing_start', { conversationId });
  }, []);

  const emitTypingStop = useCallback((conversationId: string) => {
    socketRef.current?.emit('typing_stop', { conversationId });
  }, []);

  const joinConversation = useCallback((conversationId: string) => {
    socketRef.current?.emit('join_conversation', conversationId);
  }, []);

  return { sendMessage, markRead, emitTypingStart, emitTypingStop, joinConversation };
}
