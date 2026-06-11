import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { Drug }          from '../models/drug.model';
import { StockBatch }    from '../models/stock-batch.model';
import { Dispensing }    from '../models/dispensing.model';
import { StockMovement } from '../models/stock-movement.model';
import { Patient }       from '../models/patient.model';

// ── Helpers ───────────────────────────────────────────────────────────────────

async function nextDispensingNumber(): Promise<string> {
  const year  = new Date().getFullYear();
  const count = await Dispensing.countDocuments();
  return `DISP-${year}-${String(count + 1).padStart(4, '0')}`;
}

async function getStockMap(drugIds: mongoose.Types.ObjectId[]) {
  const now = new Date();
  const agg = await StockBatch.aggregate([
    {
      $match: {
        drug:           { $in: drugIds },
        quantity:       { $gt: 0 },
        expirationDate: { $gt: now },
        isActive:       true,
      },
    },
    {
      $group: {
        _id:             '$drug',
        totalQuantity:   { $sum: '$quantity' },
        batchCount:      { $sum: 1 },
        earliestExpiry:  { $min: '$expirationDate' },
      },
    },
  ]);
  return Object.fromEntries(agg.map((a: any) => [a._id.toString(), a]));
}

// ── Catalogue médicaments ─────────────────────────────────────────────────────

export const getDrugs = async (req: Request, res: Response) => {
  try {
    const { search, category, includeInactive } = req.query;
    const filter: any = {};
    if (!includeInactive || includeInactive === 'false') filter.isActive = true;
    if (category) filter.category = category;
    if (search) {
      const rx = new RegExp(String(search), 'i');
      filter.$or = [{ name: rx }, { brandName: rx }, { dosage: rx }];
    }
    const drugs = await Drug.find(filter).sort({ name: 1 });
    res.json({ drugs });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

export const createDrug = async (req: Request, res: Response) => {
  try {
    const drug = await Drug.create(req.body);
    res.status(201).json({ drug });
  } catch (e: any) {
    if (e.code === 11000) return res.status(409).json({ message: 'Ce médicament existe déjà.' });
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

export const updateDrug = async (req: Request, res: Response) => {
  try {
    const drug = await Drug.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!drug) return res.status(404).json({ message: 'Médicament introuvable' });
    res.json({ drug });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

export const deleteDrug = async (req: Request, res: Response) => {
  try {
    const drug = await Drug.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true });
    if (!drug) return res.status(404).json({ message: 'Médicament introuvable' });
    res.json({ drug });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

export const permanentDeleteDrug = async (req: Request, res: Response) => {
  try {
    const count = await Dispensing.countDocuments({ 'items.drug': req.params.id });
    if (count > 0) {
      return res.status(409).json({
        message: `Impossible de supprimer : ce médicament est référencé dans ${count} dispensation${count > 1 ? 's' : ''}. Désactivez-le plutôt.`,
      });
    }
    await StockBatch.deleteMany({ drug: req.params.id });
    await StockMovement.deleteMany({ drug: req.params.id });
    const drug = await Drug.findByIdAndDelete(req.params.id);
    if (!drug) return res.status(404).json({ message: 'Médicament introuvable' });
    res.json({ message: 'Médicament supprimé définitivement.' });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

// ── Stock ────────────────────────────────────────────────────────────────────

export const getStock = async (req: Request, res: Response) => {
  try {
    const { search, category, lowStock } = req.query;
    const filter: any = { isActive: true };
    if (category) filter.category = category;
    if (search) {
      const rx = new RegExp(String(search), 'i');
      filter.$or = [{ name: rx }, { brandName: rx }];
    }

    const drugs = await Drug.find(filter).sort({ name: 1 });
    const stockMap = await getStockMap(drugs.map(d => d._id as mongoose.Types.ObjectId));

    let result = drugs.map(d => {
      const s    = stockMap[d._id.toString()];
      const qty  = s?.totalQuantity ?? 0;
      const status = qty === 0 ? 'out' : qty <= d.alertThreshold ? 'low' : 'ok';
      return {
        ...d.toObject(),
        currentStock:  qty,
        batchCount:    s?.batchCount    ?? 0,
        earliestExpiry: s?.earliestExpiry ?? null,
        stockStatus:   status,
      };
    });

    if (lowStock === 'true') result = result.filter(d => d.stockStatus !== 'ok');
    res.json({ stock: result });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

export const getBatchesForDrug = async (req: Request, res: Response) => {
  try {
    const batches = await StockBatch.find({ drug: req.params.drugId, isActive: true })
      .populate('receivedBy', 'firstName lastName')
      .sort({ expirationDate: 1 });
    res.json({ batches });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

export const addStock = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const { drugId, batchNumber, expirationDate, quantity, unitCostPrice, unitSalePrice, supplier } = req.body;

    const drug = await Drug.findById(drugId);
    if (!drug) return res.status(404).json({ message: 'Médicament introuvable' });

    const batch = await StockBatch.create({
      drug: drugId, batchNumber, expirationDate, supplier,
      quantity, initialQuantity: quantity,
      unitCostPrice, unitSalePrice,
      receivedAt: new Date(), receivedBy: user._id,
    });

    await StockMovement.create({
      drug: drugId, batch: batch._id,
      type: 'entry', quantity: +quantity,
      reason: `Réception lot ${batchNumber}`,
      reference: batchNumber,
      performedBy: user._id,
    });

    res.status(201).json({ batch });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

export const updateBatch = async (req: Request, res: Response) => {
  try {
    const batch = await StockBatch.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!batch) return res.status(404).json({ message: 'Lot introuvable' });
    res.json({ batch });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

// ── Dispensations ─────────────────────────────────────────────────────────────

export const getDispensings = async (req: Request, res: Response) => {
  try {
    const { patient, dateFrom, dateTo, status, page = 1, limit = 30 } = req.query;
    const filter: any = {};
    if (patient) filter.patient = patient;
    if (status)  filter.status  = status;
    if (dateFrom || dateTo) {
      filter.dispensedAt = {};
      if (dateFrom) filter.dispensedAt.$gte = new Date(String(dateFrom));
      if (dateTo)   filter.dispensedAt.$lte = new Date(String(dateTo));
    }

    const total = await Dispensing.countDocuments(filter);
    const dispensings = await Dispensing.find(filter)
      .populate({ path: 'patient', populate: { path: 'user', select: 'firstName lastName' } })
      .populate('dispensedBy', 'firstName lastName role')
      .populate('items.drug', 'name brandName form dosage unit')
      .sort({ dispensedAt: -1 })
      .skip((+page - 1) * +limit)
      .limit(+limit);

    res.json({ dispensings, total, page: +page, totalPages: Math.ceil(total / +limit) });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

export const createDispensing = async (req: Request, res: Response) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const user = (req as any).user;
    const { patientId, items, consultationId, emergencyId, notes } = req.body;
    // items: [{ drugId, quantity }]

    if (!items?.length) {
      await session.abortTransaction();
      return res.status(400).json({ message: 'Aucun médicament dans la dispensation.' });
    }

    const patient = await Patient.findById(patientId).session(session);
    if (!patient) {
      await session.abortTransaction();
      return res.status(404).json({ message: 'Patient introuvable.' });
    }

    const now = new Date();
    const dispensingItems: any[]   = [];
    const movements:       any[]   = [];
    let totalAmount = 0;

    for (const item of items) {
      const { drugId, quantity } = item;
      const qty = parseInt(quantity);

      const batches = await StockBatch.find({
        drug:           drugId,
        quantity:       { $gt: 0 },
        expirationDate: { $gt: now },
        isActive:       true,
      }).sort({ expirationDate: 1 }).session(session);

      let remaining = qty;
      for (const batch of batches) {
        if (remaining <= 0) break;
        const take = Math.min(batch.quantity, remaining);
        batch.quantity -= take;
        if (batch.quantity === 0) batch.isActive = false;
        await batch.save({ session });
        remaining -= take;

        dispensingItems.push({
          drug:       drugId,
          batch:      batch._id,
          quantity:   take,
          unitPrice:  batch.unitSalePrice,
          totalPrice: take * batch.unitSalePrice,
        });
        movements.push({
          drug:        drugId,
          batch:       batch._id,
          type:        'dispensing',
          quantity:    -take,
          performedBy: user._id,
        });
        totalAmount += take * batch.unitSalePrice;
      }

      if (remaining > 0) {
        await session.abortTransaction();
        const drug = await Drug.findById(drugId);
        return res.status(400).json({ message: `Stock insuffisant pour ${drug?.name ?? drugId}.` });
      }
    }

    const dispensingNumber = await nextDispensingNumber();
    const [dispensing] = await Dispensing.create([{
      dispensingNumber,
      patient:      patientId,
      dispensedBy:  user._id,
      consultation: consultationId,
      emergency:    emergencyId,
      items:        dispensingItems,
      totalAmount,
      status:       'completed',
      notes,
      dispensedAt:  now,
    }], { session });

    for (const m of movements) {
      m.reference = dispensingNumber;
    }
    await StockMovement.insertMany(movements, { session });

    await session.commitTransaction();

    const populated = await Dispensing.findById(dispensing._id)
      .populate({ path: 'patient', populate: { path: 'user', select: 'firstName lastName' } })
      .populate('dispensedBy', 'firstName lastName role')
      .populate('items.drug', 'name brandName form dosage unit');

    res.status(201).json({ dispensing: populated });
  } catch (e) {
    await session.abortTransaction();
    res.status(500).json({ message: 'Erreur serveur' });
  } finally {
    session.endSession();
  }
};

export const getDispensingById = async (req: Request, res: Response) => {
  try {
    const dispensing = await Dispensing.findById(req.params.id)
      .populate({ path: 'patient', populate: { path: 'user', select: 'firstName lastName' } })
      .populate('dispensedBy', 'firstName lastName role')
      .populate('items.drug', 'name brandName form dosage unit category')
      .populate('items.batch', 'batchNumber expirationDate');
    if (!dispensing) return res.status(404).json({ message: 'Dispensation introuvable' });
    res.json({ dispensing });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

export const cancelDispensing = async (req: Request, res: Response) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const user      = (req as any).user;
    const dispensing = await Dispensing.findById(req.params.id).session(session);
    if (!dispensing) {
      await session.abortTransaction();
      return res.status(404).json({ message: 'Dispensation introuvable' });
    }
    if (dispensing.status === 'cancelled') {
      await session.abortTransaction();
      return res.status(400).json({ message: 'Dispensation déjà annulée' });
    }

    for (const item of dispensing.items) {
      const batch = await StockBatch.findById(item.batch).session(session);
      if (batch) {
        batch.quantity += item.quantity;
        batch.isActive  = true;
        await batch.save({ session });
        await StockMovement.create([{
          drug:        item.drug,
          batch:       item.batch,
          type:        'adjustment',
          quantity:    item.quantity,
          reason:      `Annulation ${dispensing.dispensingNumber}`,
          reference:   dispensing.dispensingNumber,
          performedBy: user._id,
        }], { session });
      }
    }

    dispensing.status = 'cancelled';
    await dispensing.save({ session });
    await session.commitTransaction();
    res.json({ dispensing });
  } catch (e) {
    await session.abortTransaction();
    res.status(500).json({ message: 'Erreur serveur' });
  } finally {
    session.endSession();
  }
};

// ── Historique patient ────────────────────────────────────────────────────────

export const getPatientDispensings = async (req: Request, res: Response) => {
  try {
    const user    = (req as any).user;
    const { patientId } = req.params;

    if (user.role === 'patient') {
      const patient = await Patient.findOne({ user: user._id });
      if (!patient || patient._id.toString() !== patientId) {
        return res.status(403).json({ message: 'Accès refusé' });
      }
    }

    const dispensings = await Dispensing.find({ patient: patientId, status: 'completed' })
      .populate('dispensedBy', 'firstName lastName role')
      .populate('items.drug', 'name brandName form dosage unit')
      .sort({ dispensedAt: -1 });

    res.json({ dispensings });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

// ── Mouvements de stock ───────────────────────────────────────────────────────

export const getMovements = async (req: Request, res: Response) => {
  try {
    const { drug, type, dateFrom, dateTo, page = 1, limit = 50 } = req.query;
    const filter: any = {};
    if (drug)  filter.drug = drug;
    if (type)  filter.type = type;
    if (dateFrom || dateTo) {
      filter.createdAt = {};
      if (dateFrom) filter.createdAt.$gte = new Date(String(dateFrom));
      if (dateTo)   filter.createdAt.$lte = new Date(String(dateTo));
    }

    const total     = await StockMovement.countDocuments(filter);
    const movements = await StockMovement.find(filter)
      .populate('drug',        'name brandName dosage form unit')
      .populate('batch',       'batchNumber expirationDate')
      .populate('performedBy', 'firstName lastName role')
      .sort({ createdAt: -1 })
      .skip((+page - 1) * +limit)
      .limit(+limit);

    res.json({ movements, total, page: +page, totalPages: Math.ceil(total / +limit) });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

// ── Alertes stock ────────────────────────────────────────────────────────────

export const getAlerts = async (req: Request, res: Response) => {
  try {
    const drugs = await Drug.find({ isActive: true });
    const stockMap = await getStockMap(drugs.map(d => d._id as mongoose.Types.ObjectId));

    const thirtyDaysFromNow = new Date(Date.now() + 30 * 24 * 3600_000);

    const lowStock = drugs
      .map(d => {
        const qty = stockMap[d._id.toString()]?.totalQuantity ?? 0;
        return { ...d.toObject(), currentStock: qty };
      })
      .filter(d => d.currentStock <= d.alertThreshold);

    const expiringBatches = await StockBatch.find({
      expirationDate: { $gt: new Date(), $lte: thirtyDaysFromNow },
      quantity: { $gt: 0 },
      isActive: true,
    }).populate('drug', 'name brandName form dosage');

    res.json({ lowStock, expiringBatches, alertCount: lowStock.length + expiringBatches.length });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};
