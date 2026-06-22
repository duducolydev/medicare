import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { PurchaseOrder } from '../models/purchase-order.model';
import { SupplyItem }    from '../models/supply-item.model';
import { SupplyMovement } from '../models/supply-movement.model';

// ── Helpers ───────────────────────────────────────────────────────────────────

async function nextOrderNumber(): Promise<string> {
  const year  = new Date().getFullYear();
  const count = await PurchaseOrder.countDocuments();
  return `BC-${year}-${String(count + 1).padStart(4, '0')}`;
}

const ORDER_POPULATE = [
  { path: 'supplier',  select: 'name contactName phone email' },
  { path: 'items.item', select: 'name reference unit category' },
  { path: 'createdBy', select: 'firstName lastName role' },
];

function computeTotal(items: { quantityOrdered: number; unitPrice: number }[]): number {
  return items.reduce((s, i) => s + i.quantityOrdered * i.unitPrice, 0);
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

    res.json({ orders, total, page: +page, totalPages: Math.ceil(total / +limit) });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

export const getPurchaseOrderById = async (req: Request, res: Response) => {
  try {
    const order = await PurchaseOrder.findById(req.params.id).populate(ORDER_POPULATE);
    if (!order) return res.status(404).json({ message: 'Commande introuvable' });
    res.json({ order });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

export const createPurchaseOrder = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const { supplierId, items, expectedDate, notes } = req.body;

    if (!supplierId || !items?.length) {
      return res.status(400).json({ message: 'Fournisseur et au moins un article requis.' });
    }

    const orderItems = items.map((i: any) => ({
      item: i.itemId, quantityOrdered: parseInt(i.quantityOrdered), quantityReceived: 0, unitPrice: parseFloat(i.unitPrice),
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

    const populated = await PurchaseOrder.findById(order._id).populate(ORDER_POPULATE);
    res.status(201).json({ order: populated });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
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
        item: i.itemId, quantityOrdered: parseInt(i.quantityOrdered), quantityReceived: 0, unitPrice: parseFloat(i.unitPrice),
      }));
      order.totalAmount = computeTotal(order.items);
    }
    if (expectedDate !== undefined) order.expectedDate = expectedDate || undefined;
    if (notes !== undefined) order.notes = notes;

    await order.save();
    const populated = await PurchaseOrder.findById(order._id).populate(ORDER_POPULATE);
    res.json({ order: populated });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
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
    const populated = await PurchaseOrder.findById(order._id).populate(ORDER_POPULATE);
    res.json({ order: populated });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

export const receivePurchaseOrder = async (req: Request, res: Response) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const user = (req as any).user;
    const { items } = req.body; // [{ itemId, quantityReceived }]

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

    for (const recv of items) {
      const qty = parseInt(recv.quantityReceived);
      if (!qty || qty <= 0) continue;

      const line = order.items.find(l => l.item.toString() === recv.itemId);
      if (!line) continue;

      const remaining = line.quantityOrdered - line.quantityReceived;
      const toReceive = Math.min(qty, remaining);
      if (toReceive <= 0) continue;

      line.quantityReceived += toReceive;

      const supplyItem = await SupplyItem.findById(line.item).session(session);
      if (supplyItem) {
        supplyItem.currentStock += toReceive;
        await supplyItem.save({ session });
      }

      await SupplyMovement.create([{
        item: line.item, type: 'entry', quantity: toReceive,
        reason: `Réception ${order.orderNumber}`, reference: order.orderNumber,
        performedBy: user.id,
      }], { session });
    }

    const fullyReceived = order.items.every(l => l.quantityReceived >= l.quantityOrdered);
    order.status = fullyReceived ? 'received' : 'partially_received';
    if (fullyReceived) order.receivedDate = new Date();
    await order.save({ session });

    await session.commitTransaction();
    const populated = await PurchaseOrder.findById(order._id).populate(ORDER_POPULATE);
    res.json({ order: populated });
  } catch (e) {
    await session.abortTransaction();
    res.status(500).json({ message: 'Erreur serveur' });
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
    const populated = await PurchaseOrder.findById(order._id).populate(ORDER_POPULATE);
    res.json({ order: populated });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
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
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};
