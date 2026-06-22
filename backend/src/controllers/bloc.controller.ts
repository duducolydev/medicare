import { Request, Response, NextFunction } from 'express';
import { BlocIntervention } from '../models/bloc.model';
import { OperatingRoom }    from '../models/operatingRoom.model';
import { AppError }         from '../middlewares/error.middleware';

const POPULATE = [
  { path: 'patient',          select: 'patientId user',  populate: { path: 'user', select: 'firstName lastName' } },
  { path: 'surgeon',          select: 'specialty user',  populate: { path: 'user', select: 'firstName lastName' } },
  { path: 'anesthesiologist', select: 'specialty user',  populate: { path: 'user', select: 'firstName lastName' } },
  { path: 'room',             select: 'name code specialty status' },
  { path: 'createdBy',        select: 'firstName lastName' },
];

async function nextNumber(): Promise<string> {
  const year  = new Date().getFullYear();
  const count = await BlocIntervention.countDocuments();
  return `BLK-${year}-${String(count + 1).padStart(4, '0')}`;
}

// ── Salles d'opération ────────────────────────────────────────────────────────

// GET /bloc/rooms
export const getRooms = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const rooms = await OperatingRoom.find({ isActive: true }).sort({ code: 1 });
    res.json({ rooms });
  } catch (err) { next(err); }
};

// POST /bloc/rooms
export const createRoom = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const count = await OperatingRoom.countDocuments();
    const code  = `BO-${String(count + 1).padStart(2, '0')}`;
    const room  = await OperatingRoom.create({ ...req.body, code });
    res.status(201).json({ room });
  } catch (err) { next(err); }
};

// PATCH /bloc/rooms/:roomId
export const updateRoom = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const allowed = ['name','code','specialty','equipment','floor','notes','status','isActive'];
    const update: Record<string, unknown> = {};
    allowed.forEach(k => { if (req.body[k] !== undefined) update[k] = req.body[k]; });
    const room = await OperatingRoom.findByIdAndUpdate(req.params.roomId, update, { new: true, runValidators: true });
    if (!room) throw new AppError('Salle introuvable.', 404);
    res.json({ room });
  } catch (err) { next(err); }
};

// DELETE /bloc/rooms/:roomId
export const deleteRoom = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const active = await BlocIntervention.exists({ room: req.params.roomId, status: { $in: ['scheduled','in-progress'] } });
    if (active) throw new AppError('Impossible de supprimer une salle avec des interventions en cours ou programmées.', 409);
    const room = await OperatingRoom.findByIdAndDelete(req.params.roomId);
    if (!room) throw new AppError('Salle introuvable.', 404);
    res.json({ message: 'Salle supprimée.' });
  } catch (err) { next(err); }
};

// ── Interventions ─────────────────────────────────────────────────────────────

// GET /bloc
export const getInterventions = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { status, room, priority } = req.query;
    const filter: Record<string, unknown> = {};
    if (status)   filter.status   = status;
    if (room)     filter.room     = room;
    if (priority) filter.priority = priority;

    const interventions = await BlocIntervention.find(filter)
      .populate(POPULATE as never)
      .sort({ scheduledAt: -1 })
      .limit(200);
    res.json({ interventions });
  } catch (err) { next(err); }
};

// POST /bloc
export const createIntervention = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const interventionNumber = await nextNumber();
    const created = await BlocIntervention.create({ ...req.body, interventionNumber, createdBy: req.user!.id });
    const populated = await BlocIntervention.findById(created._id).populate(POPULATE as never);
    res.status(201).json({ intervention: populated });
  } catch (err) { next(err); }
};

// GET /bloc/stats
export const getStats = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
    const todayEnd   = new Date(); todayEnd.setHours(23, 59, 59, 999);
    const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);

    const [scheduled, inProgress, todayTotal, completedMonth, emergency] = await Promise.all([
      BlocIntervention.countDocuments({ status: 'scheduled' }),
      BlocIntervention.countDocuments({ status: 'in-progress' }),
      BlocIntervention.countDocuments({ scheduledAt: { $gte: todayStart, $lte: todayEnd } }),
      BlocIntervention.countDocuments({ status: 'completed', actualEndAt: { $gte: monthStart } }),
      BlocIntervention.countDocuments({ status: { $in: ['scheduled','in-progress'] }, priority: 'emergency' }),
    ]);

    res.json({ scheduled, inProgress, todayTotal, completedMonth, emergency });
  } catch (err) { next(err); }
};

// GET /bloc/:id
export const getIntervention = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const intervention = await BlocIntervention.findById(req.params.id).populate(POPULATE as never);
    if (!intervention) throw new AppError('Intervention introuvable.', 404);
    res.json({ intervention });
  } catch (err) { next(err); }
};

// PATCH /bloc/:id
export const updateIntervention = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const allowed = ['interventionType','room','scheduledAt','estimatedDuration','status','priority',
      'anesthesiaType','anesthesiologist','assistants','preOpNotes','postOpNotes','complications',
      'actualStartAt','actualEndAt','surgeon','patient'];
    const update: Record<string, unknown> = {};
    allowed.forEach(k => { if (req.body[k] !== undefined) update[k] = req.body[k]; });

    if (update.status === 'in-progress' && !update.actualStartAt) update.actualStartAt = new Date();
    if (update.status === 'completed'   && !update.actualEndAt)   update.actualEndAt   = new Date();

    const intervention = await BlocIntervention.findByIdAndUpdate(
      req.params.id, update, { new: true, runValidators: true }
    ).populate(POPULATE as never);
    if (!intervention) throw new AppError('Intervention introuvable.', 404);
    res.json({ intervention });
  } catch (err) { next(err); }
};
