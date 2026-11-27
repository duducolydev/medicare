import { Request, Response } from 'express';
import { nextSequence, maxExistingSeq } from '../models/counter.model';
import { sendError } from '../middlewares/error.middleware';
import mongoose from 'mongoose';
import { Drug }          from '../models/drug.model';
import { StockBatch }    from '../models/stock-batch.model';
import { Dispensing }    from '../models/dispensing.model';
import { StockMovement } from '../models/stock-movement.model';
import { Patient }       from '../models/patient.model';
import { MedicalRecord } from '../models/medical-record.model';
import { PurchaseOrder } from '../models/purchase-order.model';

// ── Helpers ───────────────────────────────────────────────────────────────────

async function nextDispensingNumber(): Promise<string> {
  const year   = new Date().getFullYear();
  const prefix = `DISP-${year}-`;
  return nextSequence('dispensing:' + year, prefix, 4, () => maxExistingSeq(Dispensing, 'dispensingNumber', prefix));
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
  } catch (e) { sendError(req, res, e); }
};

export const createDrug = async (req: Request, res: Response) => {
  try {
    const drug = await Drug.create(req.body);
    res.status(201).json({ drug });
  } catch (e: any) {
    if (e.code === 11000) return res.status(409).json({ message: 'Ce médicament existe déjà.' });
    sendError(req, res, e);
  }
};

export const updateDrug = async (req: Request, res: Response) => {
  try {
    const drug = await Drug.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!drug) return res.status(404).json({ message: 'Médicament introuvable' });
    res.json({ drug });
  } catch (e) { sendError(req, res, e); }
};

export const deleteDrug = async (req: Request, res: Response) => {
  try {
    const drug = await Drug.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true });
    if (!drug) return res.status(404).json({ message: 'Médicament introuvable' });
    res.json({ drug });
  } catch (e) { sendError(req, res, e); }
};

export const permanentDeleteDrug = async (req: Request, res: Response) => {
  try {
    const count = await Dispensing.countDocuments({ 'items.drug': req.params.id });
    if (count > 0) {
      return res.status(409).json({
        message: `Impossible de supprimer : ce médicament est référencé dans ${count} dispensation${count > 1 ? 's' : ''}. Désactivez-le plutôt.`,
      });
    }
    // Un médicament peut désormais être commandé en Approvisionnement
    const orderCount = await PurchaseOrder.countDocuments({ 'items.item': req.params.id, 'items.itemKind': 'drug' });
    if (orderCount > 0) {
      return res.status(409).json({
        message: `Impossible de supprimer : ce médicament figure dans ${orderCount} bon${orderCount > 1 ? 's' : ''} de commande. Désactivez-le plutôt.`,
      });
    }
    // Une ordonnance peut y faire référence
    const rxCount = await MedicalRecord.countDocuments({ 'prescriptions.drug': req.params.id });
    if (rxCount > 0) {
      return res.status(409).json({
        message: `Impossible de supprimer : ce médicament est prescrit dans ${rxCount} consultation${rxCount > 1 ? 's' : ''}. Désactivez-le plutôt.`,
      });
    }
    await StockBatch.deleteMany({ drug: req.params.id });
    await StockMovement.deleteMany({ drug: req.params.id });
    const drug = await Drug.findByIdAndDelete(req.params.id);
    if (!drug) return res.status(404).json({ message: 'Médicament introuvable' });
    res.json({ message: 'Médicament supprimé définitivement.' });
  } catch (e) { sendError(req, res, e); }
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
  } catch (e) { sendError(req, res, e); }
};

export const getBatchesForDrug = async (req: Request, res: Response) => {
  try {
    const batches = await StockBatch.find({ drug: req.params.drugId, isActive: true })
      .populate('receivedBy', 'firstName lastName')
      .sort({ expirationDate: 1 });
    res.json({ batches });
  } catch (e) { sendError(req, res, e); }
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
      receivedAt: new Date(), receivedBy: user.id,
    });

    await StockMovement.create({
      drug: drugId, batch: batch._id,
      type: 'entry', quantity: +quantity,
      reason: `Réception lot ${batchNumber}`,
      reference: batchNumber,
      performedBy: user.id,
    });

    res.status(201).json({ batch });
  } catch (e) { sendError(req, res, e); }
};

export const updateBatch = async (req: Request, res: Response) => {
  try {
    const batch = await StockBatch.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!batch) return res.status(404).json({ message: 'Lot introuvable' });
    res.json({ batch });
  } catch (e) { sendError(req, res, e); }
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
  } catch (e) { sendError(req, res, e); }
};

export const createDispensing = async (req: Request, res: Response) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const user = (req as any).user;
    const { patientId, items, consultationId, emergencyId, notes } = req.body;
    // Lignes d'ordonnance servies par cette dispensation : [{ recordId, lineIndex }]
    const prescriptionRefs: { recordId: string; lineIndex: number }[] = req.body.prescriptionRefs ?? [];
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
          performedBy: user.id,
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
      dispensedBy:  user.id,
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

    // Marquer les lignes d'ordonnance servies, dans la même transaction
    if (prescriptionRefs.length > 0) {
      await markPrescriptionsDispensed(prescriptionRefs, dispensing._id as any, session);
    }

    await session.commitTransaction();

    const populated = await Dispensing.findById(dispensing._id)
      .populate({ path: 'patient', populate: { path: 'user', select: 'firstName lastName' } })
      .populate('dispensedBy', 'firstName lastName role')
      .populate('items.drug', 'name brandName form dosage unit');

    res.status(201).json({ dispensing: populated });
  } catch (e) {
    await session.abortTransaction();
    sendError(req, res, e);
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
  } catch (e) { sendError(req, res, e); }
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
          performedBy: user.id,
        }], { session });
      }
    }

    dispensing.status = 'cancelled';
    await dispensing.save({ session });
    await session.commitTransaction();
    res.json({ dispensing });
  } catch (e) {
    await session.abortTransaction();
    sendError(req, res, e);
  } finally {
    session.endSession();
  }
};

// ── Ordonnances à délivrer ────────────────────────────────────────────────────

interface PendingPrescription {
  recordId:     string;
  lineIndex:    number;
  date:         Date;
  doctorName:   string | null;
  medication:   string;
  dosage:       string;
  frequency:    string;
  duration:     string;
  instructions?: string;
  quantity:     number;
  drug:         { _id: unknown; name: string; form?: string; dosage?: string; unit?: string };
  availableStock: number;
}

/**
 * GET /pharmacy/prescriptions/:patientId
 *
 * Lignes d'ordonnance reliées au catalogue et pas encore délivrées, avec le
 * stock disponible. Permet de délivrer depuis une ordonnance au lieu de
 * resaisir les médicaments à la main.
 */
export const getPendingPrescriptions = async (req: Request, res: Response) => {
  try {
    const { patientId } = req.params;

    const records = await MedicalRecord.find({
      patient: patientId,
      'prescriptions.drug': { $exists: true },
    })
      .populate({ path: 'doctor', select: 'specialty user', populate: { path: 'user', select: 'firstName lastName' } })
      .populate({ path: 'prescriptions.drug', select: 'name brandName form dosage unit isActive' })
      .sort({ date: -1 })
      .limit(50);

    // Stock disponible pour chiffrer ce qui est réellement délivrable
    const drugIds = records.flatMap(r =>
      (r.prescriptions ?? [])
        .map(p => (p.drug as any)?._id)
        .filter(Boolean)
    );
    const stockMap = await getStockMap(drugIds);

    const prescriptions: PendingPrescription[] = [];
    for (const rec of records) {
      const doc = rec.doctor as any;
      (rec.prescriptions ?? []).forEach((p, index) => {
        const drug = p.drug as any;
        if (!drug || p.dispensedAt) return;          // déjà délivrée ou hors catalogue
        if (drug.isActive === false) return;         // médicament retiré du catalogue
        const stock = stockMap[drug._id.toString()];
        prescriptions.push({
          recordId:    (rec._id as any).toString(),
          lineIndex:   index,
          date:        rec.date,
          doctorName:  doc?.user ? `${doc.user.firstName} ${doc.user.lastName}` : null,
          medication:  p.medication,
          dosage:      p.dosage,
          frequency:   p.frequency,
          duration:    p.duration,
          instructions: p.instructions,
          quantity:    p.quantity ?? 1,
          drug:        { _id: drug._id, name: drug.name, form: drug.form, dosage: drug.dosage, unit: drug.unit },
          availableStock: stock?.totalQuantity ?? 0,
        });
      });
    }

    res.json({ prescriptions });
  } catch (e) { sendError(req, res, e); }
};

/** Marque les lignes d'ordonnance comme délivrées (après une dispensation réussie). */
async function markPrescriptionsDispensed(
  refs: { recordId: string; lineIndex: number }[],
  dispensingId: mongoose.Types.ObjectId,
  session?: mongoose.ClientSession,
): Promise<void> {
  const now = new Date();
  for (const ref of refs) {
    if (!ref?.recordId || ref.lineIndex == null) continue;
    await MedicalRecord.updateOne(
      { _id: ref.recordId },
      {
        $set: {
          [`prescriptions.${ref.lineIndex}.dispensedAt`]: now,
          [`prescriptions.${ref.lineIndex}.dispensing`]:  dispensingId,
        },
      },
      session ? { session } : {},
    );
  }
}

// ── Historique patient ────────────────────────────────────────────────────────

export const getPatientDispensings = async (req: Request, res: Response) => {
  try {
    const user    = (req as any).user;
    const { patientId } = req.params;

    if (user.role === 'patient') {
      const patient = await Patient.findOne({ user: user.id });
      if (!patient || patient._id.toString() !== patientId) {
        return res.status(403).json({ message: 'Accès refusé' });
      }
    }

    const dispensings = await Dispensing.find({ patient: patientId, status: 'completed' })
      .populate('dispensedBy', 'firstName lastName role')
      .populate('items.drug', 'name brandName form dosage unit')
      .sort({ dispensedAt: -1 });

    res.json({ dispensings });
  } catch (e) { sendError(req, res, e); }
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
  } catch (e) { sendError(req, res, e); }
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
  } catch (e) { sendError(req, res, e); }
};
