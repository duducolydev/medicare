import { Request, Response, NextFunction } from 'express';
import { Shift }         from '../models/shift.model';
import { User }          from '../models/user.model';
import { Doctor }        from '../models/doctor.model';
import { Department }    from '../models/department.model';
import { LeaveRequest }  from '../models/leave-request.model';
import { AppError }      from '../middlewares/error.middleware';

/** Vérifie qu'aucun congé approuvé ne couvre ce jour pour ce membre du personnel. */
async function assertNoApprovedLeave(staffId: string, date: Date): Promise<void> {
  const dayStart = new Date(date); dayStart.setHours(0, 0, 0, 0);
  const dayEnd   = new Date(date); dayEnd.setHours(23, 59, 59, 999);
  const leave = await LeaveRequest.findOne({
    staff: staffId, status: 'approuve',
    startDate: { $lte: dayEnd }, endDate: { $gte: dayStart },
  });
  if (leave) {
    throw new AppError(
      `Ce membre est en congé approuvé du ${leave.startDate.toLocaleDateString('fr-FR')} au ${leave.endDate.toLocaleDateString('fr-FR')}.`,
      409,
    );
  }
}

// Populate partagé
const SHIFT_POPULATE = [
  { path: 'staff',      select: 'firstName lastName avatar role' },
  { path: 'department', select: 'name code icon' },
  { path: 'createdBy',  select: 'firstName lastName' },
];

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Parse "HH:MM" → minutes depuis minuit pour comparaison */
function toMin(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

/** Détecte si deux plages horaires se chevauchent */
function overlaps(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return toMin(aStart) < toMin(bEnd) && toMin(bStart) < toMin(aEnd);
}

// ── GET /planning/shifts ──────────────────────────────────────────────────────
// Query: from (ISO), to (ISO), department?, staffId?
export const getShifts = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { from, to, department, staffId } = req.query;

    const filter: Record<string, unknown> = {};

    if (from || to) {
      const dateRange: Record<string, Date> = {};
      if (from) dateRange.$gte = new Date(String(from));
      if (to)   dateRange.$lte = new Date(String(to));
      filter.date = dateRange;
    }
    if (department) filter.department = department;
    if (staffId)    filter.staff      = staffId;

    // Médecin : ne voit que ses propres gardes
    if (req.user!.role === 'doctor') {
      filter.staff = req.user!.id;
    }

    const shifts = await Shift.find(filter)
      .populate(SHIFT_POPULATE as any)
      .sort({ date: 1, startTime: 1 });

    res.json({ shifts });
  } catch (err) { next(err); }
};

// ── POST /planning/shifts ─────────────────────────────────────────────────────
export const createShift = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { staffId, staffRole, departmentId, date, startTime, endTime, type, notes } = req.body;

    if (!staffId || !date || !startTime || !endTime || !type)
      throw new AppError('Champs obligatoires manquants (staff, date, startTime, endTime, type).', 400);

    if (toMin(endTime) <= toMin(startTime))
      throw new AppError('L\'heure de fin doit être après l\'heure de début.', 400);

    if (type !== 'repos') await assertNoApprovedLeave(staffId, new Date(date));

    // Vérifier les conflits pour ce membre du personnel ce jour-là
    const dayStart = new Date(date); dayStart.setHours(0, 0, 0, 0);
    const dayEnd   = new Date(date); dayEnd.setHours(23, 59, 59, 999);

    const existing = await Shift.find({
      staff: staffId,
      date: { $gte: dayStart, $lte: dayEnd },
      type: { $ne: 'repos' }, // les repos ne bloquent pas
    });

    const conflict = existing.find(s => overlaps(s.startTime, s.endTime, startTime, endTime));
    if (conflict) {
      throw new AppError(
        `Conflit détecté : ce membre a déjà une plage ${conflict.startTime}–${conflict.endTime} ce jour.`,
        409
      );
    }

    const shift = await Shift.create({
      staff:      staffId,
      staffRole:  staffRole ?? 'staff',
      department: departmentId || undefined,
      date:       new Date(date),
      startTime,
      endTime,
      type,
      notes:     notes?.trim() || undefined,
      createdBy: req.user!.id,
    });

    const populated = await Shift.findById(shift._id).populate(SHIFT_POPULATE as any);
    res.status(201).json({ shift: populated });
  } catch (err) { next(err); }
};

// ── PATCH /planning/shifts/:id ────────────────────────────────────────────────
export const updateShift = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const shift = await Shift.findById(req.params.id);
    if (!shift) throw new AppError('Garde introuvable.', 404);

    const { departmentId, date, startTime, endTime, type, notes } = req.body;

    const newStart = startTime ?? shift.startTime;
    const newEnd   = endTime   ?? shift.endTime;
    const newDate  = date ? new Date(date) : shift.date;

    if (toMin(newEnd) <= toMin(newStart))
      throw new AppError('L\'heure de fin doit être après l\'heure de début.', 400);

    const newType = type ?? shift.type;
    if (newType !== 'repos' && (date || type)) {
      await assertNoApprovedLeave(shift.staff.toString(), newDate);
    }

    // Vérifier conflits en excluant ce shift lui-même
    if (startTime || endTime || date) {
      const dayStart = new Date(newDate); dayStart.setHours(0, 0, 0, 0);
      const dayEnd   = new Date(newDate); dayEnd.setHours(23, 59, 59, 999);

      const existing = await Shift.find({
        staff: shift.staff,
        date:  { $gte: dayStart, $lte: dayEnd },
        _id:   { $ne: shift._id },
        type:  { $ne: 'repos' },
      });

      const conflict = existing.find(s => overlaps(s.startTime, s.endTime, newStart, newEnd));
      if (conflict) {
        throw new AppError(
          `Conflit détecté : ce membre a déjà une plage ${conflict.startTime}–${conflict.endTime} ce jour.`,
          409
        );
      }
    }

    if (departmentId !== undefined) shift.department = departmentId || undefined as any;
    if (date)      shift.date      = new Date(date);
    if (startTime) shift.startTime = startTime;
    if (endTime)   shift.endTime   = endTime;
    if (type)      shift.type      = type;
    if (notes !== undefined) shift.notes = notes?.trim() || undefined;

    await shift.save();
    const populated = await Shift.findById(shift._id).populate(SHIFT_POPULATE as any);
    res.json({ shift: populated });
  } catch (err) { next(err); }
};

// ── DELETE /planning/shifts/:id ───────────────────────────────────────────────
export const deleteShift = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const shift = await Shift.findByIdAndDelete(req.params.id);
    if (!shift) throw new AppError('Garde introuvable.', 404);
    res.json({ message: 'Garde supprimée.' });
  } catch (err) { next(err); }
};

// ── GET /planning/staff ───────────────────────────────────────────────────────
// Retourne médecins + personnel pour le sélecteur de la grille
export const getPlanningStaff = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { department } = req.query;

    // Tous les users actifs (médecins + staff)
    const [staffUsers, doctors, departments] = await Promise.all([
      User.find({ role: 'staff', isActive: true }).select('firstName lastName avatar role').sort({ lastName: 1 }),
      Doctor.find({
        ...(department ? { department } : {}),
      })
        .populate('user', 'firstName lastName avatar role')
        .populate('department', 'name code icon')
        .sort({ 'user.lastName': 1 }),
      Department.find({ isActive: true }).select('name code icon').sort({ name: 1 }),
    ]);

    // Formater les médecins comme des membres de personnel enrichis
    const doctorMembers = doctors.map(d => ({
      _id:        (d.user as any)._id,
      firstName:  (d.user as any).firstName,
      lastName:   (d.user as any).lastName,
      avatar:     (d.user as any).avatar,
      role:       'doctor' as const,
      specialty:  d.specialty,
      department: d.department,
    }));

    res.json({ staff: staffUsers, doctors: doctorMembers, departments });
  } catch (err) { next(err); }
};

// ── GET /planning/shifts/week ─────────────────────────────────────────────────
// Retourne le résumé de la semaine (nb gardes par département)
export const getWeekSummary = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { from, to } = req.query;
    if (!from || !to) throw new AppError('Paramètres from et to requis.', 400);

    const summary = await Shift.aggregate([
      {
        $match: {
          date: { $gte: new Date(String(from)), $lte: new Date(String(to)) },
        },
      },
      {
        $group: {
          _id:   { type: '$type', date: { $dateToString: { format: '%Y-%m-%d', date: '$date' } } },
          count: { $sum: 1 },
        },
      },
    ]);

    res.json({ summary });
  } catch (err) { next(err); }
};
