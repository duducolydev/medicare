import { Request, Response, NextFunction } from 'express';
import { nextSequence, maxExistingSeq } from '../models/counter.model';
import { Vehicle }          from '../models/vehicle.model';
import { TransportRequest } from '../models/transportRequest.model';
import { User }             from '../models/user.model';
import { AppError }         from '../middlewares/error.middleware';

const DRIVER_POSITIONS = ['Chauffeur', 'Ambulancier(ère)'];

const REQ_POP = [
  { path: 'patient',     select: 'patientId user', populate: { path: 'user', select: 'firstName lastName' } },
  { path: 'requestedBy', select: 'firstName lastName' },
  { path: 'driver',      select: 'firstName lastName phone position' },
  { path: 'vehicle',     select: 'vehicleNumber name type licensePlate status capacity' },
  { path: 'createdBy',   select: 'firstName lastName' },
];

async function nextRequestNumber(): Promise<string> {
  const year   = new Date().getFullYear();
  const prefix = `TRP-${year}-`;
  return nextSequence('transport-request:' + year, prefix, 4, () => maxExistingSeq(TransportRequest, 'requestNumber', prefix));
}

async function nextVehicleNumber(): Promise<string> {
  return nextSequence('vehicle', 'VEH-', 3, () => maxExistingSeq(Vehicle, 'vehicleNumber', 'VEH-'));
}

// GET /transport/stats
export const getStats = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const today      = new Date(); today.setHours(0,0,0,0);
    const tomorrow   = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1);

    const [pending, inProgress, completedToday, availableVehicles, totalVehicles, activeDrivers] = await Promise.all([
      TransportRequest.countDocuments({ status: 'pending' }),
      TransportRequest.countDocuments({ status: { $in: ['assigned','in_progress'] } }),
      TransportRequest.countDocuments({ status: 'completed', arrivalTime: { $gte: today, $lt: tomorrow } }),
      Vehicle.countDocuments({ status: 'available' }),
      Vehicle.countDocuments(),
      User.countDocuments({ role: 'staff', position: { $in: DRIVER_POSITIONS }, isActive: true }),
    ]);

    res.json({ pending, inProgress, completedToday, availableVehicles, totalVehicles, activeDrivers });
  } catch (err) { next(err); }
};

// GET /transport/requests
export const getRequests = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { status, priority, type, driver, vehicle, dateFrom, dateTo } = req.query;
    const filter: Record<string, unknown> = {};
    if (status)   filter.status   = status;
    if (priority) filter.priority = priority;
    if (type)     filter.type     = type;
    if (driver)   filter.driver   = driver;
    if (vehicle)  filter.vehicle  = vehicle;
    if (dateFrom || dateTo) {
      const df: Record<string, Date> = {};
      if (dateFrom) df.$gte = new Date(dateFrom as string);
      if (dateTo)   df.$lte = new Date(dateTo as string + 'T23:59:59');
      filter.scheduledDate = df;
    }
    const requests = await TransportRequest.find(filter)
      .populate(REQ_POP as never).sort({ scheduledDate: -1 }).limit(500);
    res.json({ requests });
  } catch (err) { next(err); }
};

// POST /transport/requests
export const createRequest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const requestNumber = await nextRequestNumber();
    const created = await TransportRequest.create({
      ...req.body,
      requestNumber,
      requestedBy: req.user!.id,
      createdBy:   req.user!.id,
      status:      'pending',
    });
    const populated = await TransportRequest.findById(created._id).populate(REQ_POP as never);
    res.status(201).json({ request: populated });
  } catch (err) { next(err); }
};

// PATCH /transport/requests/:id
export const updateRequest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const allowed = ['priority','type','origin','destination','scheduledDate','driver','vehicle','status','notes','cancellationReason','departureTime','arrivalTime'];
    const update: Record<string, unknown> = {};
    allowed.forEach(k => { if (req.body[k] !== undefined) update[k] = req.body[k]; });

    // Auto-timestamps on status transitions
    if (req.body.status === 'in_progress' && !req.body.departureTime) update.departureTime = new Date();
    if (req.body.status === 'completed'   && !req.body.arrivalTime)   update.arrivalTime   = new Date();

    // When assigning driver+vehicle, auto-set status to assigned
    if ((req.body.driver || req.body.vehicle)) {
      const current = await TransportRequest.findById(req.params.id);
      if (current?.status === 'pending') update.status = 'assigned';
    }

    // Auto-free vehicle when request ends
    const tr = await TransportRequest.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true })
      .populate(REQ_POP as never);
    if (!tr) throw new AppError('Demande introuvable.', 404);

    if (['completed','cancelled'].includes(req.body.status) && (tr as any).vehicle?._id) {
      await Vehicle.findByIdAndUpdate((tr as any).vehicle._id, { status: 'available' });
    }
    if (req.body.status === 'in_progress' && (tr as any).vehicle?._id) {
      await Vehicle.findByIdAndUpdate((tr as any).vehicle._id, { status: 'in_use' });
    }

    res.json({ request: tr });
  } catch (err) { next(err); }
};

// DELETE /transport/requests/:id
export const deleteRequest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const tr = await TransportRequest.findOne({ _id: req.params.id, status: 'pending' });
    if (!tr) throw new AppError('Demande introuvable ou non annulable.', 404);
    await tr.deleteOne();
    res.json({ message: 'Demande supprimée.' });
  } catch (err) { next(err); }
};

// GET /transport/vehicles
export const getVehicles = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const vehicles = await Vehicle.find().sort({ vehicleNumber: 1 });
    res.json({ vehicles });
  } catch (err) { next(err); }
};

// POST /transport/vehicles
export const createVehicle = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const vehicleNumber = await nextVehicleNumber();
    const v = await Vehicle.create({ ...req.body, vehicleNumber, createdBy: req.user!.id });
    res.status(201).json({ vehicle: v });
  } catch (err) { next(err); }
};

// PATCH /transport/vehicles/:id
export const updateVehicle = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const allowed = ['name','type','licensePlate','brand','vehicleModel','year','capacity','status','lastMaintenance','nextMaintenance','notes'];
    const update: Record<string, unknown> = {};
    allowed.forEach(k => { if (req.body[k] !== undefined) update[k] = req.body[k]; });
    const v = await Vehicle.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!v) throw new AppError('Véhicule introuvable.', 404);
    res.json({ vehicle: v });
  } catch (err) { next(err); }
};

// DELETE /transport/vehicles/:id
export const deleteVehicle = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const active = await TransportRequest.exists({ vehicle: req.params.id, status: { $in: ['assigned','in_progress'] } });
    if (active) throw new AppError('Impossible de supprimer un véhicule en service.', 409);
    const v = await Vehicle.findByIdAndDelete(req.params.id);
    if (!v) throw new AppError('Véhicule introuvable.', 404);
    res.json({ message: 'Véhicule supprimé.' });
  } catch (err) { next(err); }
};

// GET /transport/drivers
export const getDrivers = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const drivers = await User.find({
      role: 'staff', position: { $in: DRIVER_POSITIONS }, isActive: true,
    }).select('firstName lastName phone position driverLicense').sort({ firstName: 1 });
    res.json({ drivers });
  } catch (err) { next(err); }
};
