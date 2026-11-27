import { Request, Response, NextFunction } from 'express';
import { nextSequence, maxExistingSeq } from '../models/counter.model';
import { Pregnancy } from '../models/pregnancy.model';
import { Delivery }  from '../models/delivery.model';
import { AppError }  from '../middlewares/error.middleware';

const PREG_POP = [
  { path: 'patient',        select: 'patientId user bloodGroup', populate: { path: 'user', select: 'firstName lastName' } },
  { path: 'assignedDoctor', select: 'specialty user',           populate: { path: 'user', select: 'firstName lastName' } },
  { path: 'createdBy',      select: 'firstName lastName' },
];

const DEL_POP = [
  { path: 'patient',   select: 'patientId user', populate: { path: 'user', select: 'firstName lastName' } },
  { path: 'pregnancy', select: 'pregnancyNumber ddr dpa gravida para' },
  { path: 'doctor',    select: 'specialty user', populate: { path: 'user', select: 'firstName lastName' } },
  { path: 'createdBy', select: 'firstName lastName' },
];

async function nextPregNumber(): Promise<string> {
  const year   = new Date().getFullYear();
  const prefix = `MAT-${year}-`;
  return nextSequence('pregnancy:' + year, prefix, 4, () => maxExistingSeq(Pregnancy, 'pregnancyNumber', prefix));
}

async function nextDelNumber(): Promise<string> {
  const year   = new Date().getFullYear();
  const prefix = `ACC-${year}-`;
  return nextSequence('delivery:' + year, prefix, 4, () => maxExistingSeq(Delivery, 'deliveryNumber', prefix));
}

// GET /maternite/stats
export const getStats = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const now        = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const [activePregnancies, highRisk, deliveriesMonth, inProgress] = await Promise.all([
      Pregnancy.countDocuments({ status: 'active' }),
      Pregnancy.countDocuments({ status: 'active', riskLevel: 'high' }),
      Delivery.countDocuments({ status: 'completed', deliveryDate: { $gte: monthStart } }),
      Delivery.countDocuments({ status: 'in-progress' }),
    ]);
    res.json({ activePregnancies, highRisk, deliveriesMonth, inProgress });
  } catch (err) { next(err); }
};

// GET /maternite/pregnancies
export const getPregnancies = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { status } = req.query;
    const filter: Record<string, unknown> = {};
    if (status) filter.status = status;
    const pregnancies = await Pregnancy.find(filter)
      .populate(PREG_POP as never)
      .sort({ createdAt: -1 })
      .limit(200);
    res.json({ pregnancies });
  } catch (err) { next(err); }
};

// POST /maternite/pregnancies
export const createPregnancy = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const pregnancyNumber = await nextPregNumber();
    const created   = await Pregnancy.create({ ...req.body, pregnancyNumber, createdBy: req.user!.id });
    const populated = await Pregnancy.findById(created._id).populate(PREG_POP as never);
    res.status(201).json({ pregnancy: populated });
  } catch (err) { next(err); }
};

// PATCH /maternite/pregnancies/:id
export const updatePregnancy = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const allowed = ['status','riskLevel','riskNotes','cpnCount','notes','assignedDoctor','ddr','dpa','gravida','para','bloodGroup'];
    const update: Record<string, unknown> = {};
    allowed.forEach(k => { if (req.body[k] !== undefined) update[k] = req.body[k]; });
    const pregnancy = await Pregnancy.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true })
      .populate(PREG_POP as never);
    if (!pregnancy) throw new AppError('Grossesse introuvable.', 404);
    res.json({ pregnancy });
  } catch (err) { next(err); }
};

// GET /maternite/deliveries
export const getDeliveries = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { status } = req.query;
    const filter: Record<string, unknown> = {};
    if (status) filter.status = status;
    if (req.query.patient) filter.patient = req.query.patient;
    const deliveries = await Delivery.find(filter)
      .populate(DEL_POP as never)
      .sort({ deliveryDate: -1 })
      .limit(200);
    res.json({ deliveries });
  } catch (err) { next(err); }
};

// POST /maternite/deliveries
export const createDelivery = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const deliveryNumber = await nextDelNumber();
    const created   = await Delivery.create({ ...req.body, deliveryNumber, createdBy: req.user!.id });
    if (req.body.status === 'completed' && req.body.pregnancy) {
      await Pregnancy.findByIdAndUpdate(req.body.pregnancy, { status: 'delivered' });
    }
    const populated = await Delivery.findById(created._id).populate(DEL_POP as never);
    res.status(201).json({ delivery: populated });
  } catch (err) { next(err); }
};

// PATCH /maternite/deliveries/:id
export const updateDelivery = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const allowed = ['status','deliveryType','deliveryDate','babyGender','babyWeight','babyHeight','apgar1','apgar5','complications','notes','doctor','fee'];
    const update: Record<string, unknown> = {};
    allowed.forEach(k => { if (req.body[k] !== undefined) update[k] = req.body[k]; });
    const delivery = await Delivery.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true })
      .populate(DEL_POP as never);
    if (!delivery) throw new AppError('Accouchement introuvable.', 404);
    if (update.status === 'completed') {
      await Pregnancy.findByIdAndUpdate(delivery.pregnancy, { status: 'delivered' });
    }
    res.json({ delivery });
  } catch (err) { next(err); }
};
