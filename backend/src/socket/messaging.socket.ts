import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { Conversation } from '../models/conversation.model';
import { Message }      from '../models/message.model';

interface AuthSocket extends Socket {
  userId?: string;
  userInfo?: { firstName: string; lastName: string; avatar?: string };
}

export function setupMessagingSocket(io: Server): void {
  // Authentification via token JWT dans le handshake
  io.use(async (socket: AuthSocket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.replace('Bearer ', '');
    if (!token) return next(new Error('Token manquant.'));
    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET || 'medicare-secret') as { id: string; firstName: string; lastName: string; avatar?: string };
      socket.userId   = payload.id;
      socket.userInfo = { firstName: payload.firstName, lastName: payload.lastName, avatar: payload.avatar };
      next();
    } catch {
      next(new Error('Token invalide.'));
    }
  });

  io.on('connection', (socket: AuthSocket) => {
    const userId = socket.userId!;

    // Rejoindre toutes les salles de ses conversations
    Conversation.find({ participants: userId }).select('_id').then(convs => {
      convs.forEach(c => socket.join(`conv:${c._id}`));
    });

    // Rejoindre la salle personnelle pour les notifications directes
    socket.join(`user:${userId}`);

    // ── Envoyer un message ────────────────────────────────────────────────────
    socket.on('send_message', async (data: { conversationId: string; content: string; type?: string }, ack) => {
      try {
        const conv = await Conversation.findOne({ _id: data.conversationId, participants: userId });
        if (!conv) { ack?.({ error: 'Conversation introuvable.' }); return; }

        const msg = await Message.create({
          conversation: conv._id,
          sender:       userId,
          content:      data.content.trim(),
          type:         data.type ?? 'text',
          readBy:       [{ user: userId, readAt: new Date() }],
        });

        await msg.populate('sender', 'firstName lastName avatar role position');

        // Mettre à jour lastMessage et lastActivity sur la conversation
        await Conversation.findByIdAndUpdate(conv._id, { lastMessage: msg._id, lastActivity: new Date() });

        // Émettre le message à tous les participants de la salle
        io.to(`conv:${conv._id}`).emit('new_message', {
          conversationId: conv._id.toString(),
          message: msg.toObject(),
        });

        // Notifier les participants qui ne sont PAS dans la salle (pour mettre à jour la liste)
        const populated = await Conversation.findById(conv._id)
          .populate('participants', 'firstName lastName avatar role position')
          .populate('lastMessage', 'content sender createdAt deleted');

        (populated?.participants as unknown as { _id: { toString(): string } }[])?.forEach(p => {
          if (p._id.toString() !== userId) {
            io.to(`user:${p._id}`).emit('conversation_updated', { conversation: populated?.toObject() });
          }
        });

        ack?.({ message: msg.toObject() });
      } catch (e) {
        ack?.({ error: 'Erreur envoi message.' });
      }
    });

    // ── Marquer comme lu ──────────────────────────────────────────────────────
    socket.on('mark_read', async (data: { conversationId: string }) => {
      try {
        await Message.updateMany(
          { conversation: data.conversationId, 'readBy.user': { $ne: userId }, deleted: false },
          { $push: { readBy: { user: userId, readAt: new Date() } } }
        );
        socket.to(`conv:${data.conversationId}`).emit('messages_read', {
          conversationId: data.conversationId,
          userId,
        });
      } catch {}
    });

    // ── Indicateur de frappe ──────────────────────────────────────────────────
    socket.on('typing_start', (data: { conversationId: string }) => {
      socket.to(`conv:${data.conversationId}`).emit('user_typing', {
        conversationId: data.conversationId,
        userId,
        userInfo: socket.userInfo,
      });
    });

    socket.on('typing_stop', (data: { conversationId: string }) => {
      socket.to(`conv:${data.conversationId}`).emit('user_stopped_typing', {
        conversationId: data.conversationId,
        userId,
      });
    });

    // ── Rejoindre une salle spécifique (après création d'une conv) ────────────
    socket.on('join_conversation', (conversationId: string) => {
      socket.join(`conv:${conversationId}`);
    });

    socket.on('disconnect', () => {
      // Socket.IO nettoie automatiquement les rooms
    });
  });
}
