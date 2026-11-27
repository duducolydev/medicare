import { Request, Response, NextFunction } from 'express';
import { nextSequence, maxExistingSeq } from '../models/counter.model';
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
  const year   = new Date().getFullYear();
  const prefix = `BLK-${year}-`;
  return nextSequence('bloc:' + year, prefix, 4, () => maxExistingSeq(BlocIntervention, 'interventionNumber', prefix));
}

/** Statuts qui occupent réellement un créneau. */
const BOOKED = ['scheduled', 'in-progress'];

/**
 * Refuse une double réservation de la salle ou du chirurgien.
 *
 * Deux interventions se chevauchent si leurs créneaux
 * [début, début + durée estimée] se recoupent. Sans ce contrôle, deux
 * opérations pouvaient être planifiées dans la même salle à la même heure.
 *
 * @param excludeId intervention à ignorer (cas d'une modification)
 */
async function assertNoBlocConflict(
  data: { room?: unknown; surgeon?: unknown; scheduledAt?: unknown; estimatedDuration?: unknown },
  excludeId?: string,
): Promise<void> {
  const { room, surgeon, scheduledAt, estimatedDuration } = data;
  if (!scheduledAt || !estimatedDuration) return;

  const start = new Date(scheduledAt as string);
  const end   = new Date(start.getTime() + Number(estimatedDuration) * 60_000);
  if (Number.isNaN(start.getTime())) return;

  // Fenêtre large : on recoupe ensuite précisément en mémoire
  const windowStart = new Date(start.getTime() - 24 * 3600_000);
  const candidates = await BlocIntervention.find({
    status: { $in: BOOKED },
    scheduledAt: { $gte: windowStart, $lte: end },
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
    $or: [
      ...(room    ? [{ room }]       : []),
      ...(surgeon ? [{ surgeon }]    : []),
    ],
  }).populate([
    { path: 'room',    select: 'name code' },
    { path: 'surgeon', select: 'user', populate: { path: 'user', select: 'firstName lastName' } },
  ] as never);

  const fmt = (d: Date) => d.toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

  for (const other of candidates) {
    const oStart = new Date(other.scheduledAt);
    const oEnd   = new Date(oStart.getTime() + other.estimatedDuration * 60_000);
    if (oEnd <= start || oStart >= end) continue;   // pas de chevauchement

    if (room && String((other.room as any)?._id ?? other.room) === String(room)) {
      const name = (other.room as any)?.name ?? (other.room as any)?.code ?? 'cette salle';
      throw new AppError(
        `La salle ${name} est déjà occupée par l'intervention ${other.interventionNumber} (${fmt(oStart)} — ${fmt(oEnd)}).`,
        409,
      );
    }
    if (surgeon && String((other.surgeon as any)?._id ?? other.surgeon) === String(surgeon)) {
      const u = (other.surgeon as any)?.user;
      const name = u ? `Dr ${u.firstName} ${u.lastName}` : 'Ce chirurgien';
      throw new AppError(
        `${name} opère déjà sur l'intervention ${other.interventionNumber} (${fmt(oStart)} — ${fmt(oEnd)}).`,
        409,
      );
    }
  }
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
    const code = await nextSequence('operating-room', 'BO-', 2, () => maxExistingSeq(OperatingRoom, 'code', 'BO-'));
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
    if (req.query.patient) filter.patient = req.query.patient;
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
    await assertNoBlocConflict(req.body);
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
      'actualStartAt','actualEndAt','surgeon','patient','fee'];
    const update: Record<string, unknown> = {};
    allowed.forEach(k => { if (req.body[k] !== undefined) update[k] = req.body[k]; });

    if (update.status === 'in-progress' && !update.actualStartAt) update.actualStartAt = new Date();
    if (update.status === 'completed'   && !update.actualEndAt)   update.actualEndAt   = new Date();

    // Replanification : vérifier le créneau avec les valeurs résultantes
    if (update.room || update.surgeon || update.scheduledAt || update.estimatedDuration) {
      const current = await BlocIntervention.findById(req.params.id).select('room surgeon scheduledAt estimatedDuration status');
      if (!current) throw new AppError('Intervention introuvable.', 404);
      const nextStatus = (update.status ?? current.status) as string;
      if (BOOKED.includes(nextStatus)) {
        await assertNoBlocConflict({
          room:              update.room              ?? current.room,
          surgeon:           update.surgeon           ?? current.surgeon,
          scheduledAt:       update.scheduledAt       ?? current.scheduledAt,
          estimatedDuration: update.estimatedDuration ?? current.estimatedDuration,
        }, req.params.id);
      }
    }

    const intervention = await BlocIntervention.findByIdAndUpdate(
      req.params.id, update, { new: true, runValidators: true }
    ).populate(POPULATE as never);
    if (!intervention) throw new AppError('Intervention introuvable.', 404);
    res.json({ intervention });
  } catch (err) { next(err); }
};
