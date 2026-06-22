import { Request, Response, NextFunction } from 'express';
import { AuditLog } from '../models/audit-log.model';

// GET /audit — admin only
export const getAuditLogs = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const {
      userId, action, resource, success,
      dateFrom, dateTo, page = 1, limit = 50,
    } = req.query;

    const filter: Record<string, unknown> = {};
    if (userId)   filter.userId   = userId;
    if (action)   filter.action   = action;
    if (resource) filter.resource = resource;
    if (success !== undefined && success !== '') filter.success = success === 'true';

    if (dateFrom || dateTo) {
      const range: Record<string, Date> = {};
      if (dateFrom) range.$gte = new Date(String(dateFrom));
      if (dateTo)   { const d = new Date(String(dateTo)); d.setHours(23, 59, 59, 999); range.$lte = d; }
      filter.timestamp = range;
    }

    const skip = (Number(page) - 1) * Number(limit);
    const [logs, total] = await Promise.all([
      AuditLog.find(filter).sort({ timestamp: -1 }).skip(skip).limit(Number(limit)),
      AuditLog.countDocuments(filter),
    ]);

    res.json({ logs, total, page: Number(page), totalPages: Math.ceil(total / Number(limit)) });
  } catch (err) { next(err); }
};

// GET /audit/stats — summary counts for dashboard
export const getAuditStats = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [byAction, failedLogins, recent] = await Promise.all([
      AuditLog.aggregate([{ $group: { _id: '$action', count: { $sum: 1 } } }]),
      AuditLog.countDocuments({ action: 'LOGIN_FAILED', timestamp: { $gte: since24h } }),
      AuditLog.countDocuments({ timestamp: { $gte: since24h } }),
    ]);

    const actions = Object.fromEntries(byAction.map((a: any) => [a._id, a.count]));
    res.json({ actions, failedLoginsLast24h: failedLogins, eventsLast24h: recent });
  } catch (err) { next(err); }
};
