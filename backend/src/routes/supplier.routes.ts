import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import {
  getSuppliers, createSupplier, updateSupplier, deleteSupplier, permanentDeleteSupplier,
} from '../controllers/supplier.controller';

import { validate } from '../middlewares/validate.middleware';
import { createSupplierSchema, updateSupplierSchema } from '../validators/logistics.validators';

const router = Router();
router.use(authenticate);

router.get('/',                authorize('admin', 'staff'), getSuppliers);
router.post('/',               authorize('admin', 'staff'), validate({ body: createSupplierSchema }), createSupplier);
router.patch('/:id',           authorize('admin', 'staff'), validate({ body: updateSupplierSchema }), updateSupplier);
router.delete('/:id',           authorize('admin'), deleteSupplier);
router.delete('/:id/permanent', authorize('admin'), permanentDeleteSupplier);

export default router;
