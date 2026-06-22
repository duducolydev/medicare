import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { LeaveRequest } from '../models/leave-request.model';
import { User } from '../models/user.model';
import { pushNotif, pushToRoles } from '../services/notification.service';

const ANNUAL_PAID_LEAVE_DAYS = 30;

const POPULATE = [
  { path: 'staff', select: 'firstName lastName avatar role' },
  { path: 'requestedBy', select: 'firstName lastName' },
  { path: 'reviewedBy',  select: 'firstName lastName' },
];

function daysBetween(start: Date, end: Date): number {
  const ms = end.getTime() - start.getTime();
  return Math.round(ms / (24 * 3600 * 1000)) + 1;
}

function fmt(d: Date): string { return d.toLocaleDateString('fr-FR'); }

// ── Tableau de bord ───────────────────────────────────────────────────────────

export const getLeaveStats = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthEnd   = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

    const filter: any = {};
    if (user.role === 'doctor') filter.staff = user.id;

    const [pending, onLeaveToday, approvedThisMonth] = await Promise.all([
      LeaveRequest.countDocuments({ ...filter, status: 'en_attente' }),
      LeaveRequest.countDocuments({ ...filter, status: 'approuve', startDate: { $lte: now }, endDate: { $gte: now } }),
      LeaveRequest.countDocuments({ ...filter, status: 'approuve', startDate: { $lte: monthEnd }, endDate: { $gte: monthStart } }),
    ]);

    res.json({ pending, onLeaveToday, approvedThisMonth });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

// ── Demandes ──────────────────────────────────────────────────────────────────

export const getLeaveRequests = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const { status, type, staff } = req.query;

    const filter: any = {};
    if (user.role === 'doctor') filter.staff = user.id;
    else if (staff) filter.staff = staff;

    if (status && status !== 'all') filter.status = status;
    if (type && type !== 'all') filter.type = type;

    const requests = await LeaveRequest.find(filter).populate(POPULATE as any).sort({ createdAt: -1 });
    res.json({ requests });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

export const getCurrentLeaves = async (req: Request, res: Response) => {
  try {
    const now = new Date();
    const leaves = await LeaveRequest.find({ status: 'approuve', endDate: { $gte: now } })
      .populate(POPULATE as any)
      .sort({ startDate: 1 });
    res.json({ leaves });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

export const createLeaveRequest = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const { type, startDate, endDate, reason, staffId: bodyStaffId } = req.body;

    if (!type) return res.status(400).json({ message: 'Le type de congé est requis.' });
    if (!startDate || !endDate) return res.status(400).json({ message: 'Les dates de début et de fin sont requises.' });

    const start = new Date(startDate);
    const end   = new Date(endDate);
    if (end < start) return res.status(400).json({ message: 'La date de fin doit être après la date de début.' });

    let staffId = user.id;
    let staffRole: 'doctor' | 'staff' = user.role === 'doctor' ? 'doctor' : 'staff';

    if (user.role === 'admin' && bodyStaffId) {
      const targetUser = await User.findById(bodyStaffId);
      if (!targetUser) return res.status(404).json({ message: 'Membre introuvable.' });
      staffId   = bodyStaffId;
      staffRole = targetUser.role === 'doctor' ? 'doctor' : 'staff';
    }

    const days = daysBetween(start, end);

    const leave = await LeaveRequest.create({
      staff: staffId, staffRole, type, startDate: start, endDate: end,
      days, reason: reason?.trim() || undefined, requestedBy: user.id,
    });

    const populated = await LeaveRequest.findById(leave._id).populate(POPULATE as any);
    const staffName = `${(populated!.staff as any).firstName} ${(populated!.staff as any).lastName}`;

    pushToRoles(
      ['admin'], 'leave_requested' as any, 'Nouvelle demande de congé',
      `${staffName} — ${days} jour(s) du ${fmt(start)} au ${fmt(end)}`,
      '/conges',
    ).catch(() => {});

    res.status(201).json({ request: populated });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

export const updateLeaveRequest = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const leave = await LeaveRequest.findById(req.params.id);
    if (!leave) return res.status(404).json({ message: 'Demande introuvable.' });

    const isOwner = leave.staff.toString() === user.id;
    const isAdmin = user.role === 'admin';
    if (!isOwner && !isAdmin) return res.status(403).json({ message: 'Vous ne pouvez gérer que vos propres demandes.' });

    const { type, startDate, endDate, reason, status } = req.body;

    if (status === 'annule') {
      if (leave.status === 'refuse' || leave.status === 'annule') {
        return res.status(400).json({ message: 'Cette demande est déjà clôturée.' });
      }
      if (leave.status === 'approuve' && leave.endDate < new Date()) {
        return res.status(400).json({ message: 'Impossible d\'annuler un congé déjà terminé. Utilisez la suppression si besoin de corriger.' });
      }
      leave.status = 'annule';
      await leave.save();
      const populated = await LeaveRequest.findById(leave._id).populate(POPULATE as any);
      return res.json({ request: populated });
    }

    if (leave.status !== 'en_attente') {
      return res.status(400).json({ message: 'Seules les demandes en attente peuvent être modifiées.' });
    }

    if (type) leave.type = type;
    if (startDate) leave.startDate = new Date(startDate);
    if (endDate)   leave.endDate   = new Date(endDate);
    if (reason !== undefined) leave.reason = reason?.trim() || undefined;
    if (leave.endDate < leave.startDate) return res.status(400).json({ message: 'La date de fin doit être après la date de début.' });
    leave.days = daysBetween(leave.startDate, leave.endDate);

    await leave.save();
    const populated = await LeaveRequest.findById(leave._id).populate(POPULATE as any);
    res.json({ request: populated });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

export const updateLeaveStatus = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const { status, reviewNote } = req.body;
    if (!['approuve', 'refuse'].includes(status)) return res.status(400).json({ message: 'Statut invalide.' });

    const leave = await LeaveRequest.findById(req.params.id);
    if (!leave) return res.status(404).json({ message: 'Demande introuvable.' });
    if (leave.status !== 'en_attente') return res.status(400).json({ message: 'Cette demande a déjà été traitée.' });

    leave.status     = status;
    leave.reviewedBy = user.id;
    leave.reviewedAt = new Date();
    leave.reviewNote = reviewNote?.trim() || undefined;
    await leave.save();

    const populated = await LeaveRequest.findById(leave._id).populate(POPULATE as any);

    pushNotif(
      leave.staff.toString(),
      status === 'approuve' ? ('leave_approved' as any) : ('leave_rejected' as any),
      status === 'approuve' ? 'Congé approuvé' : 'Congé refusé',
      `Votre demande du ${fmt(leave.startDate)} au ${fmt(leave.endDate)} a été ${status === 'approuve' ? 'approuvée' : 'refusée'}.${reviewNote ? ' Motif : ' + reviewNote.trim() : ''}`,
      '/conges',
    ).catch(() => {});

    res.json({ request: populated });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

export const deleteLeaveRequest = async (req: Request, res: Response) => {
  try {
    const leave = await LeaveRequest.findByIdAndDelete(req.params.id);
    if (!leave) return res.status(404).json({ message: 'Demande introuvable.' });
    res.json({ message: 'Demande supprimée.' });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

// ── Soldes ────────────────────────────────────────────────────────────────────

export const getMyLeaveBalance = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const year      = new Date().getFullYear();
    const yearStart = new Date(year, 0, 1);
    const yearEnd   = new Date(year, 11, 31, 23, 59, 59, 999);

    const used = await LeaveRequest.aggregate([
      { $match: {
        staff: new mongoose.Types.ObjectId(user.id), type: 'conge_paye', status: 'approuve',
        startDate: { $lte: yearEnd }, endDate: { $gte: yearStart },
      } },
      { $group: { _id: null, total: { $sum: '$days' } } },
    ]);

    const usedDays = used[0]?.total ?? 0;
    res.json({ year, quota: ANNUAL_PAID_LEAVE_DAYS, used: usedDays, remaining: Math.max(0, ANNUAL_PAID_LEAVE_DAYS - usedDays) });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

export const getLeaveBalances = async (req: Request, res: Response) => {
  try {
    const year      = new Date().getFullYear();
    const yearStart = new Date(year, 0, 1);
    const yearEnd   = new Date(year, 11, 31, 23, 59, 59, 999);

    const [staffUsers, used] = await Promise.all([
      User.find({ role: { $in: ['doctor', 'staff'] }, isActive: true }).select('firstName lastName avatar role').sort({ lastName: 1 }),
      LeaveRequest.aggregate([
        { $match: { type: 'conge_paye', status: 'approuve', startDate: { $lte: yearEnd }, endDate: { $gte: yearStart } } },
        { $group: { _id: '$staff', total: { $sum: '$days' } } },
      ]),
    ]);

    const usedMap = Object.fromEntries(used.map(u => [u._id.toString(), u.total]));
    const balances = staffUsers.map(u => {
      const usedDays = usedMap[(u._id as any).toString()] ?? 0;
      return { staff: u, quota: ANNUAL_PAID_LEAVE_DAYS, used: usedDays, remaining: Math.max(0, ANNUAL_PAID_LEAVE_DAYS - usedDays) };
    });

    res.json({ year, balances });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};
