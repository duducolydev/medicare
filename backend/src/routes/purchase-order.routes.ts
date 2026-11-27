import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import {
  getPurchaseOrders, getPurchaseOrderById, createPurchaseOrder, updatePurchaseOrder,
  sendPurchaseOrder, receivePurchaseOrder, cancelPurchaseOrder, deletePurchaseOrder,
} from '../controllers/purchase-order.controller';

import { validate } from '../middlewares/validate.middleware';
import {
  createPurchaseOrderSchema, updatePurchaseOrderSchema, receivePurchaseOrderSchema,
} from '../validators/logistics.validators';

const router = Router();
router.use(authenticate);

router.get('/',             authorize('admin', 'staff'), getPurchaseOrders);
router.get('/:id',          authorize('admin', 'staff'), getPurchaseOrderById);
router.post('/',            authorize('admin', 'staff'), validate({ body: createPurchaseOrderSchema }), createPurchaseOrder);
router.patch('/:id',        authorize('admin', 'staff'), validate({ body: updatePurchaseOrderSchema }), updatePurchaseOrder);
router.post('/:id/send',    authorize('admin', 'staff'), sendPurchaseOrder);
router.post('/:id/receive', authorize('admin', 'staff'), validate({ body: receivePurchaseOrderSchema }), receivePurchaseOrder);
router.post('/:id/cancel',  authorize('admin', 'staff'), cancelPurchaseOrder);
router.delete('/:id',       authorize('admin'), deletePurchaseOrder);

export default router;
