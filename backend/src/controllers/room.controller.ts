import mongoose from 'mongoose';
import { Request, Response, NextFunction } from 'express';
import { Room, IRoom, BedStatus } from '../models/room.model';
import { AppError } from '../middlewares/error.middleware';

const POPULATE = [
  { path: 'department', select: 'name code icon floor' },
  {
    path: 'beds.currentAdmission',
    model: 'Admission',
    populate: { path: 'patient', model: 'Patient', populate: { path: 'user', select: 'firstName lastName' } },
  },
];

const BED_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

// Recalcule le statut global de la chambre depuis l'état des lits
function recomputeStatus(room: IRoom): void {
  if (room.status === 'maintenance' || room.status === 'reserved') return;
  if (room.beds.length === 0) { room.status = 'available'; return; }
  const occupied = room.beds.filter(b => b.status === 'occupied').length;
  if (occupied === 0)                room.status = 'available';
  else if (occupied === room.beds.length) room.status = 'full';
  else                               room.status = 'partial';
}

// ── Liste ─────────────────────────────────────────────────────────────────────

export const getRooms = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { department, status, type } = req.query;
    const filter: Record<string, unknown> = {};
    if (department) filter.department = department;
    if (status)     filter.status     = status;
    if (type)       filter.type       = type;

    const rooms = await Room.find(filter).populate(POPULATE as any).sort({ number: 1 });

    const totalBeds     = rooms.reduce((s, r) => s + r.beds.length, 0);
    const availableBeds = rooms.reduce((s, r) => s + r.beds.filter(b => b.status === 'available').length, 0);
    const occupiedBeds  = rooms.reduce((s, r) => s + r.beds.filter(b => b.status === 'occupied').length, 0);
    const reservedBeds  = rooms.reduce((s, r) => s + r.beds.filter(b => b.status === 'reserved').length, 0);

    const stats = {
      total:         rooms.length,
      available:     rooms.filter(r => r.status === 'available').length,
      partial:       rooms.filter(r => r.status === 'partial').length,
      full:          rooms.filter(r => r.status === 'full').length,
      maintenance:   rooms.filter(r => r.status === 'maintenance').length,
      reserved:      rooms.filter(r => r.status === 'reserved').length,
      totalBeds,
      availableBeds,
      occupiedBeds,
      reservedBeds,
    };

    res.json({ rooms, stats });
  } catch (err) { next(err); }
};

// ── Chambres ayant des lits disponibles ─────────────────────────────────────

export const getAvailableRooms = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { department } = req.query;
    const filter: Record<string, unknown> = { status: { $in: ['available', 'partial'] } };
    if (department) filter.department = department;

    const rooms = await Room.find(filter)
      .populate('department', 'name code floor')
      .sort({ number: 1 });

    res.json({ rooms });
  } catch (err) { next(err); }
};

// ── Créer ─────────────────────────────────────────────────────────────────────

export const createRoom = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { number, department, floor, type, notes, dailyRate } = req.body;
    let { totalBeds } = req.body;

    if (!number?.trim())  throw new AppError('Le numéro de chambre est requis.', 400);
    if (!department)      throw new AppError('Le service est requis.', 400);

    const exists = await Room.findOne({ number: number.trim(), department });
    if (exists) throw new AppError(`La chambre ${number.trim()} existe déjà dans ce service.`, 409);

    totalBeds = Math.min(Math.max(Number(totalBeds) || 1, 1), 6);
    const beds = BED_LETTERS.slice(0, totalBeds).map(l => ({ number: l, status: 'available' as BedStatus }));

    const room = await Room.create({
      number:     number.trim(),
      department,
      floor:      floor?.trim() || undefined,
      type:       type || 'standard',
      beds,
      status:     'available',
      notes:      notes?.trim() || undefined,
      dailyRate:  Math.max(0, Number(dailyRate) || 0),
    });

    const populated = await Room.findById(room._id).populate(POPULATE as any);
    res.status(201).json({ room: populated });
  } catch (err) { next(err); }
};

// ── Mettre à jour ─────────────────────────────────────────────────────────────

export const updateRoom = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const room = await Room.findById(req.params.id);
    if (!room) throw new AppError('Chambre introuvable.', 404);

    const { number, floor, type, status, notes, totalBeds, dailyRate } = req.body;

    if (number !== undefined) room.number = number.trim();
    if (floor  !== undefined) room.floor  = floor?.trim()  || undefined;
    if (type   !== undefined) room.type   = type;
    if (notes  !== undefined) room.notes  = notes?.trim()  || undefined;
    if (dailyRate !== undefined) room.dailyRate = Math.max(0, Number(dailyRate) || 0);

    // Ajustement du nombre de lits
    if (totalBeds !== undefined) {
      const target = Math.min(Math.max(Number(totalBeds), 1), 6);
      const current = room.beds.length;
      if (target > current) {
        const toAdd = BED_LETTERS.slice(current, target);
        for (const l of toAdd) room.beds.push({ number: l, status: 'available' });
      } else if (target < current) {
        // Ne supprimer que les lits libres en fin de liste
        for (let i = current - 1; i >= target; i--) {
          if (room.beds[i].status !== 'available')
            throw new AppError(`Impossible de réduire : le lit ${room.beds[i].number} est ${room.beds[i].status === 'occupied' ? 'occupé' : 'réservé'}.`, 400);
          room.beds.splice(i, 1);
        }
      }
    }

    // Changement de statut global (maintenance / reserved / available)
    if (status !== undefined) {
      const hasOccupied = room.beds.some(b => b.status === 'occupied');
      if (hasOccupied && status !== 'partial' && status !== 'full')
        throw new AppError('Des lits sont encore occupés. Déchargez d\'abord les patients.', 400);
      if (status === 'maintenance' || status === 'reserved') {
        room.status = status;
      } else {
        // Retour à un statut calculé depuis les lits
        recomputeStatus(room);
      }
    } else {
      recomputeStatus(room);
    }

    await room.save();
    const populated = await Room.findById(room._id).populate(POPULATE as any);
    res.json({ room: populated });
  } catch (err) { next(err); }
};

// ── Supprimer ─────────────────────────────────────────────────────────────────

export const deleteRoom = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const room = await Room.findById(req.params.id);
    if (!room) throw new AppError('Chambre introuvable.', 404);

    const hasOccupied = room.beds.some(b => b.status === 'occupied');
    if (hasOccupied) throw new AppError('Impossible de supprimer : des lits sont encore occupés.', 400);

    await room.deleteOne();
    res.json({ message: 'Chambre supprimée.' });
  } catch (err) { next(err); }
};

// ── Helpers exportés pour les autres controllers ─────────────────────────────

/**
 * Vérifie qu'un lit est attribuable, sans rien modifier.
 * À appeler avant de créer l'enregistrement qui l'occupera.
 */
export async function assertBedAvailable(
  roomId: mongoose.Types.ObjectId | string,
  bedNumber?: string,
): Promise<void> {
  const room = await Room.findById(roomId);
  if (!room) throw new AppError('Chambre introuvable.', 404);
  if (room.status === 'maintenance') throw new AppError('Cette chambre est en maintenance.', 400);
  if (bedNumber) {
    const bed = room.beds.find(b => b.number === bedNumber);
    if (!bed) throw new AppError(`Le lit ${bedNumber} n'existe pas dans cette chambre.`, 404);
    if (bed.status !== 'available') throw new AppError(`Le lit ${bedNumber} n'est pas disponible.`, 409);
  } else if (!room.beds.some(b => b.status === 'available')) {
    throw new AppError('Aucun lit disponible dans cette chambre.', 409);
  }
}

/** Assigne un lit (auto ou spécifié) et met à jour le statut de la chambre. */
export async function assignBed(
  roomId: mongoose.Types.ObjectId | string,
  admissionId: mongoose.Types.ObjectId | string,
  bedNumber?: string,
): Promise<{ bedNumber: string; room: IRoom }> {
  const room = await Room.findById(roomId);
  if (!room) throw new AppError('Chambre introuvable.', 404);
  if (room.status === 'maintenance') throw new AppError('Cette chambre est en maintenance.', 400);
  if (room.status === 'full') throw new AppError('Cette chambre est complète — aucun lit disponible.', 409);

  let bed;
  if (bedNumber) {
    bed = room.beds.find(b => b.number === bedNumber);
    if (!bed) throw new AppError(`Le lit ${bedNumber} n'existe pas dans cette chambre.`, 404);
    if (bed.status !== 'available') throw new AppError(`Le lit ${bedNumber} n'est pas disponible.`, 409);
  } else {
    bed = room.beds.find(b => b.status === 'available');
    if (!bed) throw new AppError('Aucun lit disponible dans cette chambre.', 409);
  }

  bed.status = 'occupied';
  bed.currentAdmission = admissionId as any;
  recomputeStatus(room);
  await room.save();
  return { bedNumber: bed.number, room };
}

/** Libère le lit associé à une admission et met à jour le statut de la chambre. */
export async function freeBed(
  roomId: mongoose.Types.ObjectId | string,
  admissionId: mongoose.Types.ObjectId | string,
): Promise<void> {
  const room = await Room.findById(roomId);
  if (!room) return;
  const bed = room.beds.find(b => String(b.currentAdmission) === String(admissionId));
  if (bed) {
    bed.status = 'available';
    bed.currentAdmission = undefined;
  }
  recomputeStatus(room);
  await room.save();
}
