import { Request, Response } from 'express';
import { sendError } from '../middlewares/error.middleware';
import { Supplier }      from '../models/supplier.model';
import { PurchaseOrder } from '../models/purchase-order.model';

export const getSuppliers = async (req: Request, res: Response) => {
  try {
    const { search, includeInactive } = req.query;
    const filter: any = {};
    if (!includeInactive || includeInactive === 'false') filter.isActive = true;
    if (search) {
      const rx = new RegExp(String(search), 'i');
      filter.$or = [{ name: rx }, { contactName: rx }, { phone: rx }, { email: rx }];
    }
    const suppliers = await Supplier.find(filter).sort({ name: 1 });
    res.json({ suppliers });
  } catch (e) { sendError(req, res, e); }
};

export const createSupplier = async (req: Request, res: Response) => {
  try {
    const supplier = await Supplier.create(req.body);
    res.status(201).json({ supplier });
  } catch (e) { sendError(req, res, e); }
};

export const updateSupplier = async (req: Request, res: Response) => {
  try {
    const supplier = await Supplier.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!supplier) return res.status(404).json({ message: 'Fournisseur introuvable' });
    res.json({ supplier });
  } catch (e) { sendError(req, res, e); }
};

export const deleteSupplier = async (req: Request, res: Response) => {
  try {
    const supplier = await Supplier.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true });
    if (!supplier) return res.status(404).json({ message: 'Fournisseur introuvable' });
    res.json({ supplier });
  } catch (e) { sendError(req, res, e); }
};

export const permanentDeleteSupplier = async (req: Request, res: Response) => {
  try {
    const count = await PurchaseOrder.countDocuments({ supplier: req.params.id });
    if (count > 0) {
      return res.status(409).json({
        message: `Impossible de supprimer : ce fournisseur est référencé dans ${count} commande${count > 1 ? 's' : ''}. Désactivez-le plutôt.`,
      });
    }
    const supplier = await Supplier.findByIdAndDelete(req.params.id);
    if (!supplier) return res.status(404).json({ message: 'Fournisseur introuvable' });
    res.json({ message: 'Fournisseur supprimé définitivement.' });
  } catch (e) { sendError(req, res, e); }
};
