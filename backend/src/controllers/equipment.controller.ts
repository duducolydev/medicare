import { Request, Response, NextFunction } from 'express';
import { nextSequence, maxExistingSeq } from '../models/counter.model';
import { Equipment } from '../models/equipment.model';
import { AppError }  from '../middlewares/error.middleware';

const POPULATE = [{ path: 'maintenanceHistory.performedBy', select: 'firstName lastName' }];

async function nextNumber(): Promise<string> {
  const year   = new Date().getFullYear();
  const prefix = `EQP-${year}-`;
  return nextSequence('equipment:' + year, prefix, 4, () => maxExistingSeq(Equipment, 'equipmentNumber', prefix));
}

// GET /equipment
export const getEquipments = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { status, category, search, includeRetired } = req.query;
    const filter: Record<string, unknown> = {};

    if (!includeRetired) filter.isActive = true;
    if (status)   filter.status   = status;
    if (category) filter.category = category;
    if (search) {
      const q = new RegExp(String(search), 'i');
      filter.$or = [{ name: q }, { equipmentNumber: q }, { location: q }, { brand: q }, { serialNumber: q }];
    }

    const equipments = await Equipment.find(filter).populate(POPULATE as never).sort({ createdAt: -1 });
    res.json({ equipments });
  } catch (err) { next(err); }
};

// POST /equipment
export const createEquipment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const equipmentNumber = await nextNumber();
    const created = await Equipment.create({ ...req.body, equipmentNumber });
    res.status(201).json({ equipment: created });
  } catch (err) { next(err); }
};

// GET /equipment/:id
export const getEquipment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const eq = await Equipment.findById(req.params.id).populate(POPULATE as never);
    if (!eq) throw new AppError('Équipement introuvable.', 404);
    res.json({ equipment: eq });
  } catch (err) { next(err); }
};

// PATCH /equipment/:id
export const updateEquipment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const allowed = ['name','category','brand','modelName','serialNumber','status','location','purchaseDate','purchasePrice','warrantyExpiry','nextMaintenanceAt','notes','isActive'];
    const update: Record<string, unknown> = {};
    allowed.forEach(k => { if (req.body[k] !== undefined) update[k] = req.body[k]; });

    const eq = await Equipment.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true }).populate(POPULATE as never);
    if (!eq) throw new AppError('Équipement introuvable.', 404);
    res.json({ equipment: eq });
  } catch (err) { next(err); }
};

// POST /equipment/:id/maintenance
export const addMaintenance = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const eq = await Equipment.findById(req.params.id);
    if (!eq) throw new AppError('Équipement introuvable.', 404);

    eq.maintenanceHistory.push({ ...req.body, performedBy: req.user!.id, date: new Date() });
    eq.lastMaintenanceAt = new Date();
    if (req.body.nextDueDate) eq.nextMaintenanceAt = new Date(req.body.nextDueDate);
    if (eq.status === 'maintenance') eq.status = 'operational';

    await eq.save();
    const populated = await Equipment.findById(eq._id).populate(POPULATE as never);
    res.status(201).json({ equipment: populated });
  } catch (err) { next(err); }
};

// DELETE /equipment/:id
export const deleteEquipment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const eq = await Equipment.findByIdAndDelete(req.params.id);
    if (!eq) throw new AppError('Équipement introuvable.', 404);
    res.json({ message: 'Équipement supprimé.' });
  } catch (err) { next(err); }
};

// GET /equipment/stats
export const getStats = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const soon = new Date(Date.now() + 30 * 86400000);
    const [total, operational, maintenance, broken, retired, dueSoon, byCategory] = await Promise.all([
      Equipment.countDocuments({ isActive: true }),
      Equipment.countDocuments({ isActive: true, status: 'operational' }),
      Equipment.countDocuments({ isActive: true, status: 'maintenance' }),
      Equipment.countDocuments({ isActive: true, status: 'broken' }),
      Equipment.countDocuments({ status: 'retired' }),
      Equipment.countDocuments({ isActive: true, nextMaintenanceAt: { $lte: soon } }),
      Equipment.aggregate([
        { $match: { isActive: true } },
        { $group: { _id: '$category', count: { $sum: 1 } } },
      ]),
    ]);

    res.json({
      total, operational, maintenance, broken, retired, dueSoon,
      byCategory: Object.fromEntries(byCategory.map(x => [x._id, x.count])),
    });
  } catch (err) { next(err); }
};
