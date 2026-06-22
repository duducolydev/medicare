import { Request, Response } from 'express';
import { SupplyItem }     from '../models/supply-item.model';
import { SupplyMovement } from '../models/supply-movement.model';
import { PurchaseOrder }  from '../models/purchase-order.model';

// ── Catalogue / Stock ─────────────────────────────────────────────────────────

export const getSupplyItems = async (req: Request, res: Response) => {
  try {
    const { search, category, includeInactive, lowStock } = req.query;
    const filter: any = {};
    if (!includeInactive || includeInactive === 'false') filter.isActive = true;
    if (category) filter.category = category;
    if (search) {
      const rx = new RegExp(String(search), 'i');
      filter.$or = [{ name: rx }, { reference: rx }];
    }

    let items = await SupplyItem.find(filter).sort({ name: 1 });
    let result = items.map(i => ({
      ...i.toObject(),
      stockStatus: i.currentStock === 0 ? 'out' : i.currentStock <= i.alertThreshold ? 'low' : 'ok',
    }));

    if (lowStock === 'true') result = result.filter(i => i.stockStatus !== 'ok');
    res.json({ items: result });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

export const createSupplyItem = async (req: Request, res: Response) => {
  try {
    const item = await SupplyItem.create(req.body);
    res.status(201).json({ item });
  } catch (e: any) {
    if (e.code === 11000) return res.status(409).json({ message: 'Cet article existe déjà.' });
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

export const updateSupplyItem = async (req: Request, res: Response) => {
  try {
    const body = { ...req.body };
    delete body.currentStock; // la quantité ne se modifie que via mouvements
    const item = await SupplyItem.findByIdAndUpdate(req.params.id, body, { new: true, runValidators: true });
    if (!item) return res.status(404).json({ message: 'Article introuvable' });
    res.json({ item });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

export const deleteSupplyItem = async (req: Request, res: Response) => {
  try {
    const item = await SupplyItem.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true });
    if (!item) return res.status(404).json({ message: 'Article introuvable' });
    res.json({ item });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

export const permanentDeleteSupplyItem = async (req: Request, res: Response) => {
  try {
    const count = await PurchaseOrder.countDocuments({ 'items.item': req.params.id });
    if (count > 0) {
      return res.status(409).json({
        message: `Impossible de supprimer : cet article est référencé dans ${count} commande${count > 1 ? 's' : ''}. Désactivez-le plutôt.`,
      });
    }
    await SupplyMovement.deleteMany({ item: req.params.id });
    const item = await SupplyItem.findByIdAndDelete(req.params.id);
    if (!item) return res.status(404).json({ message: 'Article introuvable' });
    res.json({ message: 'Article supprimé définitivement.' });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

// ── Mouvements / Ajustement manuel ────────────────────────────────────────────

export const adjustStock = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const { quantity, type = 'adjustment', reason } = req.body;
    const qty = parseInt(quantity);
    if (!qty) return res.status(400).json({ message: 'Quantité invalide.' });

    const item = await SupplyItem.findById(req.params.id);
    if (!item) return res.status(404).json({ message: 'Article introuvable' });

    const newStock = item.currentStock + qty;
    if (newStock < 0) return res.status(400).json({ message: 'Stock insuffisant pour cet ajustement.' });

    item.currentStock = newStock;
    await item.save();

    const movement = await SupplyMovement.create({
      item: item._id, type, quantity: qty, reason, performedBy: user.id,
    });

    res.status(201).json({ item, movement });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

export const getMovements = async (req: Request, res: Response) => {
  try {
    const { item, type, dateFrom, dateTo, page = 1, limit = 50 } = req.query;
    const filter: any = {};
    if (item) filter.item = item;
    if (type) filter.type = type;
    if (dateFrom || dateTo) {
      filter.createdAt = {};
      if (dateFrom) filter.createdAt.$gte = new Date(String(dateFrom));
      if (dateTo)   filter.createdAt.$lte = new Date(String(dateTo));
    }

    const total     = await SupplyMovement.countDocuments(filter);
    const movements = await SupplyMovement.find(filter)
      .populate('item', 'name reference unit category')
      .populate('performedBy', 'firstName lastName role')
      .sort({ createdAt: -1 })
      .skip((+page - 1) * +limit)
      .limit(+limit);

    res.json({ movements, total, page: +page, totalPages: Math.ceil(total / +limit) });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

// ── Alertes ───────────────────────────────────────────────────────────────────

export const getAlerts = async (req: Request, res: Response) => {
  try {
    const items = await SupplyItem.find({ isActive: true });
    const lowStock = items
      .filter(i => i.currentStock <= i.alertThreshold)
      .map(i => ({ ...i.toObject(), stockStatus: i.currentStock === 0 ? 'out' : 'low' }));

    res.json({ lowStock, alertCount: lowStock.length });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};
