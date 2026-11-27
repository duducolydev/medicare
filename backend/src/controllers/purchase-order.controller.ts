import { Request, Response } from 'express';
import { nextSequence, maxExistingSeq } from '../models/counter.model';
import { sendError } from '../middlewares/error.middleware';
import { recordPurchaseExpense } from '../services/accounting.service';
import mongoose from 'mongoose';
import { PurchaseOrder } from '../models/purchase-order.model';
import { SupplyItem }    from '../models/supply-item.model';
import { SupplyMovement } from '../models/supply-movement.model';
import { Drug }          from '../models/drug.model';
import { StockBatch }    from '../models/stock-batch.model';
import { StockMovement } from '../models/stock-movement.model';

// ── Helpers ───────────────────────────────────────────────────────────────────

async function nextOrderNumber(): Promise<string> {
  const year   = new Date().getFullYear();
  const prefix = `BC-${year}-`;
  return nextSequence('purchase-order:' + year, prefix, 4, () => maxExistingSeq(PurchaseOrder, 'orderNumber', prefix));
}

const ORDER_POPULATE = [
  { path: 'supplier',  select: 'name contactName phone email' },
  { path: 'createdBy', select: 'firstName lastName role' },
];

function computeTotal(items: { quantityOrdered: number; unitPrice: number }[]): number {
  return items.reduce((s, i) => s + i.quantityOrdered * i.unitPrice, 0);
}

/**
 * Renseigne `items[].item` selon `itemKind` : article d'approvisionnement ou
 * médicament. Un populate Mongoose classique ne le permet pas, les deux
 * collections étant différentes.
 */
async function populateOrderItems(orders: unknown): Promise<any> {
  const isArray = Array.isArray(orders);
  // Objets simples : un document Mongoose refuse qu'on remplace un ObjectId par un objet
  const list: any[] = (isArray ? orders as any[] : [orders])
    .filter(Boolean)
    .map(o => (typeof o?.toObject === 'function' ? o.toObject() : o));

  const supplyIds: string[] = [];
  const drugIds:   string[] = [];
  for (const order of list) {
    for (const line of order?.items ?? []) {
      const id = String(line.item?._id ?? line.item);
      (line.itemKind === 'drug' ? drugIds : supplyIds).push(id);
    }
  }

  const [supplies, drugs] = await Promise.all([
    supplyIds.length ? SupplyItem.find({ _id: { $in: supplyIds } }).select('name reference unit category currentStock').lean() : [],
    drugIds.length   ? Drug.find({ _id: { $in: drugIds } }).select('name brandName form formLabel dosage unit category defaultSalePrice').lean() : [],
  ]);
  const byId = new Map<string, unknown>();
  for (const s of supplies) byId.set(String(s._id), { ...s, itemKind: 'supply' });
  for (const d of drugs)    byId.set(String(d._id), { ...d, itemKind: 'drug' });

  for (const order of list) {
    for (const line of order?.items ?? []) {
      const doc = byId.get(String(line.item?._id ?? line.item));
      if (doc) line.item = doc;
    }
  }
  return isArray ? list : list[0];
}

// ── CRUD ──────────────────────────────────────────────────────────────────────

export const getPurchaseOrders = async (req: Request, res: Response) => {
  try {
    const { status, supplier, search, page = 1, limit = 30 } = req.query;
    const filter: any = {};
    if (status && status !== 'all') filter.status = status;
    if (supplier) filter.supplier = supplier;
    if (search) filter.orderNumber = new RegExp(String(search), 'i');

    const total  = await PurchaseOrder.countDocuments(filter);
    const orders = await PurchaseOrder.find(filter)
      .populate(ORDER_POPULATE)
      .sort({ createdAt: -1 })
      .skip((+page - 1) * +limit)
      .limit(+limit);

    const populated = await populateOrderItems(orders);
    res.json({ orders: populated, total, page: +page, totalPages: Math.ceil(total / +limit) });
  } catch (e) { sendError(req, res, e); }
};

export const getPurchaseOrderById = async (req: Request, res: Response) => {
  try {
    const order = await PurchaseOrder.findById(req.params.id).populate(ORDER_POPULATE);
    if (!order) return res.status(404).json({ message: 'Commande introuvable' });
    res.json({ order: await populateOrderItems(order) });
  } catch (e) { sendError(req, res, e); }
};

export const createPurchaseOrder = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const { supplierId, items, expectedDate, notes } = req.body;

    if (!supplierId || !items?.length) {
      return res.status(400).json({ message: 'Fournisseur et au moins un article requis.' });
    }

    const orderItems = items.map((i: any) => ({
      item: i.itemId, itemKind: i.itemKind === 'drug' ? 'drug' : 'supply',
      quantityOrdered: parseInt(i.quantityOrdered), quantityReceived: 0, unitPrice: parseFloat(i.unitPrice),
    }));

    const order = await PurchaseOrder.create({
      orderNumber:  await nextOrderNumber(),
      supplier:     supplierId,
      items:        orderItems,
      totalAmount:  computeTotal(orderItems),
      expectedDate: expectedDate || undefined,
      notes,
      createdBy:    user.id,
    });

    const populated = await populateOrderItems(await PurchaseOrder.findById(order._id).populate(ORDER_POPULATE));
    res.status(201).json({ order: populated });
  } catch (e) { sendError(req, res, e); }
};

export const updatePurchaseOrder = async (req: Request, res: Response) => {
  try {
    const order = await PurchaseOrder.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Commande introuvable' });
    if (order.status !== 'draft') {
      return res.status(400).json({ message: 'Seules les commandes en brouillon peuvent être modifiées.' });
    }

    const { supplierId, items, expectedDate, notes } = req.body;
    if (supplierId) order.supplier = supplierId;
    if (items?.length) {
      order.items = items.map((i: any) => ({
        item: i.itemId, itemKind: i.itemKind === 'drug' ? 'drug' : 'supply',
      quantityOrdered: parseInt(i.quantityOrdered), quantityReceived: 0, unitPrice: parseFloat(i.unitPrice),
      }));
      order.totalAmount = computeTotal(order.items);
    }
    if (expectedDate !== undefined) order.expectedDate = expectedDate || undefined;
    if (notes !== undefined) order.notes = notes;

    await order.save();
    const populated = await populateOrderItems(await PurchaseOrder.findById(order._id).populate(ORDER_POPULATE));
    res.json({ order: populated });
  } catch (e) { sendError(req, res, e); }
};

export const sendPurchaseOrder = async (req: Request, res: Response) => {
  try {
    const order = await PurchaseOrder.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Commande introuvable' });
    if (order.status !== 'draft') {
      return res.status(400).json({ message: 'Seules les commandes en brouillon peuvent être envoyées.' });
    }
    order.status = 'sent';
    await order.save();
    const populated = await populateOrderItems(await PurchaseOrder.findById(order._id).populate(ORDER_POPULATE));
    res.json({ order: populated });
  } catch (e) { sendError(req, res, e); }
};

export const receivePurchaseOrder = async (req: Request, res: Response) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const user = (req as any).user;
    // [{ itemId, quantityReceived, batchNumber?, expirationDate?, unitSalePrice? }]
    // Les trois derniers champs ne concernent que les médicaments, qui entrent
    // en stock sous forme de lot daté.
    const { items } = req.body;

    const order = await PurchaseOrder.findById(req.params.id).session(session);
    if (!order) {
      await session.abortTransaction();
      return res.status(404).json({ message: 'Commande introuvable' });
    }
    if (!['sent', 'partially_received'].includes(order.status)) {
      await session.abortTransaction();
      return res.status(400).json({ message: 'Cette commande ne peut pas être réceptionnée dans son état actuel.' });
    }
    if (!items?.length) {
      await session.abortTransaction();
      return res.status(400).json({ message: 'Aucun article à réceptionner.' });
    }

    let receivedValue = 0;   // valeur de la marchandise reçue dans cette opération

    for (const recv of items) {
      const qty = parseInt(recv.quantityReceived);
      if (!qty || qty <= 0) continue;

      const line = order.items.find(l => l.item.toString() === recv.itemId);
      if (!line) continue;

      const remaining = line.quantityOrdered - line.quantityReceived;
      const toReceive = Math.min(qty, remaining);
      if (toReceive <= 0) continue;

      if (line.itemKind === 'drug') {
        // ── Médicament : entrée en stock sous forme de lot (péremption obligatoire) ──
        const drug = await Drug.findById(line.item).session(session);
        if (!drug) {
          await session.abortTransaction();
          return res.status(404).json({ message: 'Médicament introuvable dans le catalogue.' });
        }
        if (!recv.expirationDate) {
          await session.abortTransaction();
          return res.status(400).json({ message: `Date de péremption requise pour ${drug.name}.` });
        }
        const expiration = new Date(recv.expirationDate);
        if (Number.isNaN(expiration.getTime()) || expiration <= new Date()) {
          await session.abortTransaction();
          return res.status(400).json({ message: `Date de péremption invalide ou déjà passée pour ${drug.name}.` });
        }

        const batchNumber = String(recv.batchNumber ?? '').trim() || `${order.orderNumber}-${drug.name.slice(0, 6).toUpperCase()}`;
        const salePrice   = Number(recv.unitSalePrice) > 0 ? Number(recv.unitSalePrice) : drug.defaultSalePrice;

        line.quantityReceived += toReceive;
        receivedValue += toReceive * line.unitPrice;

        const [batch] = await StockBatch.create([{
          drug: line.item, batchNumber, expirationDate: expiration,
          quantity: toReceive, initialQuantity: toReceive,
          unitCostPrice: line.unitPrice, unitSalePrice: salePrice,
          supplier: (order.supplier as any)?.name ?? undefined,
          receivedAt: new Date(), receivedBy: user.id,
        }], { session });

        await StockMovement.create([{
          drug: line.item, batch: batch._id,
          type: 'entry', quantity: toReceive,
          reason: `Réception ${order.orderNumber} — lot ${batchNumber}`,
          reference: order.orderNumber,
          performedBy: user.id,
        }], { session });
      } else {
        // ── Article d'approvisionnement : stock simple ────────────────────────
        const supplyItem = await SupplyItem.findById(line.item).session(session);
        if (!supplyItem) {
          await session.abortTransaction();
          return res.status(404).json({ message: 'Article introuvable.' });
        }

        line.quantityReceived += toReceive;
        receivedValue += toReceive * line.unitPrice;

        supplyItem.currentStock += toReceive;
        await supplyItem.save({ session });

        await SupplyMovement.create([{
          item: line.item, type: 'entry', quantity: toReceive,
          reason: `Réception ${order.orderNumber}`, reference: order.orderNumber,
          performedBy: user.id,
        }], { session });
      }
    }

    const fullyReceived = order.items.every(l => l.quantityReceived >= l.quantityOrdered);
    order.status = fullyReceived ? 'received' : 'partially_received';
    if (fullyReceived) order.receivedDate = new Date();
    await order.save({ session });

    await session.commitTransaction();
    const populated = await populateOrderItems(await PurchaseOrder.findById(order._id).populate(ORDER_POPULATE));

    // Constate la dépense en Comptabilité (hors transaction : une écriture
    // comptable ratée ne doit pas annuler une réception de stock déjà faite)
    await recordPurchaseExpense(populated, receivedValue, user.id, !fullyReceived);

    res.json({ order: populated });
  } catch (e) {
    await session.abortTransaction();
    sendError(req, res, e);
  } finally {
    session.endSession();
  }
};

export const cancelPurchaseOrder = async (req: Request, res: Response) => {
  try {
    const order = await PurchaseOrder.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Commande introuvable' });
    if (!['draft', 'sent'].includes(order.status)) {
      return res.status(400).json({ message: 'Impossible d\'annuler une commande déjà (partiellement) reçue.' });
    }
    order.status = 'cancelled';
    await order.save();
    const populated = await populateOrderItems(await PurchaseOrder.findById(order._id).populate(ORDER_POPULATE));
    res.json({ order: populated });
  } catch (e) { sendError(req, res, e); }
};

export const deletePurchaseOrder = async (req: Request, res: Response) => {
  try {
    const order = await PurchaseOrder.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Commande introuvable' });
    if (order.status !== 'draft') {
      return res.status(400).json({ message: 'Seules les commandes en brouillon peuvent être supprimées.' });
    }
    await PurchaseOrder.findByIdAndDelete(req.params.id);
    res.json({ message: 'Commande supprimée.' });
  } catch (e) { sendError(req, res, e); }
};
