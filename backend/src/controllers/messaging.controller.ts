import { Request, Response, NextFunction } from 'express';
import { Conversation } from '../models/conversation.model';
import { Message }      from '../models/message.model';
import { User }         from '../models/user.model';
import { AppError }     from '../middlewares/error.middleware';

const USER_SELECT = 'firstName lastName avatar role position';

// GET /messages/conversations
export const getConversations = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!.id;
    const convs  = await Conversation.find({ participants: userId })
      .populate('participants', USER_SELECT)
      .populate({ path: 'lastMessage', select: 'content sender createdAt type deleted' })
      .sort({ lastActivity: -1 })
      .limit(100);

    // Ajouter le nombre de messages non lus pour chaque conversation
    const withUnread = await Promise.all(convs.map(async c => {
      const unread = await Message.countDocuments({
        conversation: c._id,
        sender: { $ne: userId },
        'readBy.user': { $ne: userId },
        deleted: false,
      });
      return { ...c.toObject(), unreadCount: unread };
    }));

    res.json({ conversations: withUnread });
  } catch (err) { next(err); }
};

// POST /messages/conversations  — crée ou retrouve une conv directe
export const getOrCreateDirect = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const meId     = req.user!.id;
    const { targetUserId } = req.body;
    if (!targetUserId) throw new AppError('targetUserId requis.', 400);

    const target = await User.findById(targetUserId).select(USER_SELECT);
    if (!target) throw new AppError('Utilisateur introuvable.', 404);

    // Chercher une conversation directe existante entre les deux
    let conv = await Conversation.findOne({
      type: 'direct',
      participants: { $all: [meId, targetUserId], $size: 2 },
    }).populate('participants', USER_SELECT)
      .populate({ path: 'lastMessage', select: 'content sender createdAt type deleted' });

    if (!conv) {
      conv = await Conversation.create({
        type:         'direct',
        participants: [meId, targetUserId],
        createdBy:    meId,
        lastActivity: new Date(),
      });
      conv = await Conversation.findById(conv._id)
        .populate('participants', USER_SELECT)
        .populate({ path: 'lastMessage', select: 'content sender createdAt type deleted' }) as typeof conv;
    }

    res.json({ conversation: conv });
  } catch (err) { next(err); }
};

// POST /messages/conversations/group
export const createGroup = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const meId = req.user!.id;
    const { name, participantIds } = req.body;
    if (!name?.trim()) throw new AppError('Nom du groupe requis.', 400);
    if (!Array.isArray(participantIds) || participantIds.length < 1) throw new AppError('Au moins un autre participant requis.', 400);

    const allIds = [...new Set([meId, ...participantIds])];
    const conv   = await Conversation.create({
      type: 'group', name: name.trim(),
      participants: allIds, createdBy: meId, lastActivity: new Date(),
    });
    const populated = await Conversation.findById(conv._id).populate('participants', USER_SELECT);
    res.status(201).json({ conversation: populated });
  } catch (err) { next(err); }
};

// GET /messages/conversations/:id/messages
export const getMessages = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!.id;
    const conv   = await Conversation.findOne({ _id: req.params.id, participants: userId });
    if (!conv) throw new AppError('Conversation introuvable.', 404);

    const { before, limit = 50 } = req.query;
    const filter: Record<string, unknown> = { conversation: conv._id };
    if (before) filter.createdAt = { $lt: new Date(before as string) };

    const messages = await Message.find(filter)
      .populate('sender', USER_SELECT)
      .sort({ createdAt: -1 })
      .limit(Number(limit));

    res.json({ messages: messages.reverse() });
  } catch (err) { next(err); }
};

// GET /messages/unread-count
export const getUnreadCount = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!.id;
    const convIds = (await Conversation.find({ participants: userId }).select('_id')).map(c => c._id);
    const count   = await Message.countDocuments({
      conversation: { $in: convIds },
      sender:       { $ne: userId },
      'readBy.user':{ $ne: userId },
      deleted:      false,
    });
    res.json({ unreadCount: count });
  } catch (err) { next(err); }
};

// GET /messages/users — liste des utilisateurs disponibles pour démarrer une conv
export const getAvailableUsers = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { q } = req.query;
    const filter: Record<string, unknown> = {
      _id: { $ne: req.user!.id },
      isActive: true,
      role:     { $in: ['admin','doctor','staff'] },
    };
    if (q) {
      const regex = new RegExp(q as string, 'i');
      filter.$or  = [{ firstName: regex }, { lastName: regex }, { email: regex }];
    }
    const users = await User.find(filter).select(USER_SELECT + ' email').limit(50);
    res.json({ users });
  } catch (err) { next(err); }
};
