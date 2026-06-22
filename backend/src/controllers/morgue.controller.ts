import { Request, Response, NextFunction } from 'express';
import { MorgueBody } from '../models/morgue.model';
import { AppError }  from '../middlewares/error.middleware';

const POPULATE = [
  { path: 'admittedBy',      select: 'firstName lastName role' },
  { path: 'doctorDeclarant', select: 'firstName lastName' },
  { path: 'releasedBy',      select: 'firstName lastName' },
  { path: 'patient',         select: 'patientId user', populate: { path: 'user', select: 'firstName lastName' } },
];

async function nextNumber(): Promise<string> {
  const year  = new Date().getFullYear();
  const count = await MorgueBody.countDocuments();
  return `MRG-${year}-${String(count + 1).padStart(4, '0')}`;
}

// GET /morgue
export const getBodies = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { status, search, page = 1, limit = 50 } = req.query;
    const filter: Record<string, unknown> = {};

    if (status)  filter.status = status;
    if (search) {
      const q = new RegExp(String(search), 'i');
      filter.$or = [{ firstName: q }, { lastName: q }, { bodyNumber: q }, { slot: q }];
    }

    const skip = (Number(page) - 1) * Number(limit);
    const [bodies, total] = await Promise.all([
      MorgueBody.find(filter).populate(POPULATE as never).sort({ admittedAt: -1 }).skip(skip).limit(Number(limit)),
      MorgueBody.countDocuments(filter),
    ]);

    res.json({ bodies, total, page: Number(page), totalPages: Math.ceil(total / Number(limit)) });
  } catch (err) { next(err); }
};

// POST /morgue
export const admitBody = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const bodyNumber = await nextNumber();
    const created = await MorgueBody.create({
      ...req.body,
      bodyNumber,
      admittedBy: req.user!.id,
      admittedAt: new Date(),
      status: 'admitted',
    });
    const populated = await MorgueBody.findById(created._id).populate(POPULATE as never);
    res.status(201).json({ body: populated });
  } catch (err) { next(err); }
};

// GET /morgue/:id
export const getBody = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const body = await MorgueBody.findById(req.params.id).populate(POPULATE as never);
    if (!body) throw new AppError('Corps introuvable.', 404);
    res.json({ body });
  } catch (err) { next(err); }
};

// PATCH /morgue/:id
export const updateBody = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const allowed = ['lastName','firstName','gender','dateOfBirth','dateOfDeath','circumstance','causeOfDeath','slot','doctorDeclarant','deathCertificateNumber','patient','notes'];
    const update: Record<string, unknown> = {};
    allowed.forEach(k => { if (req.body[k] !== undefined) update[k] = req.body[k]; });

    const body = await MorgueBody.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true }).populate(POPULATE as never);
    if (!body) throw new AppError('Corps introuvable.', 404);
    res.json({ body });
  } catch (err) { next(err); }
};

// POST /morgue/:id/release
export const releaseBody = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { releasedTo } = req.body;
    if (!releasedTo) throw new AppError('Le nom du réceptionnaire est requis.', 400);

    const body = await MorgueBody.findByIdAndUpdate(
      req.params.id,
      { status: 'released', releasedAt: new Date(), releasedTo, releasedBy: req.user!.id },
      { new: true }
    ).populate(POPULATE as never);
    if (!body) throw new AppError('Corps introuvable.', 404);
    res.json({ body });
  } catch (err) { next(err); }
};

// POST /morgue/:id/transfer
export const transferBody = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { transferredTo } = req.body;
    if (!transferredTo) throw new AppError('La destination du transfert est requise.', 400);

    const body = await MorgueBody.findByIdAndUpdate(
      req.params.id,
      { status: 'transferred', releasedAt: new Date(), transferredTo, releasedBy: req.user!.id },
      { new: true }
    ).populate(POPULATE as never);
    if (!body) throw new AppError('Corps introuvable.', 404);
    res.json({ body });
  } catch (err) { next(err); }
};

// GET /morgue/stats
export const getStats = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const now  = new Date();
    const som  = new Date(now.getFullYear(), now.getMonth(), 1);

    const [total, admitted, released, transferred, thisMonth, byCircumstance] = await Promise.all([
      MorgueBody.countDocuments(),
      MorgueBody.countDocuments({ status: 'admitted' }),
      MorgueBody.countDocuments({ status: 'released' }),
      MorgueBody.countDocuments({ status: 'transferred' }),
      MorgueBody.countDocuments({ admittedAt: { $gte: som } }),
      MorgueBody.aggregate([{ $group: { _id: '$circumstance', count: { $sum: 1 } } }]),
    ]);

    res.json({
      total, admitted, released, transferred, thisMonth,
      byCircumstance: Object.fromEntries(byCircumstance.map(x => [x._id, x.count])),
    });
  } catch (err) { next(err); }
};
