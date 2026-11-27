import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import {
  getSupplyItems, createSupplyItem, updateSupplyItem, deleteSupplyItem, permanentDeleteSupplyItem,
  adjustStock, getMovements, getAlerts,
} from '../controllers/supply.controller';

import { validate } from '../middlewares/validate.middleware';
import {
  createSupplyItemSchema, updateSupplyItemSchema, adjustStockSchema,
} from '../validators/logistics.validators';

const router = Router();
router.use(authenticate);

// Catalogue / Stock
router.get('/items',                  authorize('admin', 'staff'), getSupplyItems);
router.post('/items',                 authorize('admin', 'staff'), validate({ body: createSupplyItemSchema }), createSupplyItem);
router.patch('/items/:id',            authorize('admin', 'staff'), validate({ body: updateSupplyItemSchema }), updateSupplyItem);
router.delete('/items/:id',           authorize('admin'), deleteSupplyItem);
router.delete('/items/:id/permanent', authorize('admin'), permanentDeleteSupplyItem);
router.post('/items/:id/adjust',      authorize('admin', 'staff'), validate({ body: adjustStockSchema }), adjustStock);

// Mouvements
router.get('/movements', authorize('admin', 'staff'), getMovements);

// Alertes
router.get('/alerts', authorize('admin', 'staff'), getAlerts);

export default router;
