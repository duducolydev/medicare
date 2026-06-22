import { Request, Response, NextFunction } from 'express';
import { Notification } from '../models/notification.model';

// GET /notifications?limit=20&page=1&unreadOnly=true
export const getNotifications = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId     = req.user!.id;
    const page       = Math.max(1, Number(req.query.page)  || 1);
    const limit      = Math.min(50, Number(req.query.limit) || 20);
    const unreadOnly = req.query.unreadOnly === 'true';

    const filter: Record<string, unknown> = { recipient: userId };
    if (unreadOnly) filter.read = false;

    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Notification.countDocuments(filter),
      Notification.countDocuments({ recipient: userId, read: false }),
    ]);

    res.json({ notifications, total, page, totalPages: Math.ceil(total / limit), unreadCount });
  } catch (err) { next(err); }
};

// PATCH /notifications/:id/read
export const markRead = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    await Notification.updateOne(
      { _id: req.params.id, recipient: req.user!.id },
      { read: true },
    );
    res.json({ ok: true });
  } catch (err) { next(err); }
};

// PATCH /notifications/read-all
export const markAllRead = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    await Notification.updateMany({ recipient: req.user!.id, read: false }, { read: true });
    res.json({ ok: true });
  } catch (err) { next(err); }
};

// GET /notifications/unread-count
export const getUnreadCount = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const count = await Notification.countDocuments({ recipient: req.user!.id, read: false });
    res.json({ count });
  } catch (err) { next(err); }
};
