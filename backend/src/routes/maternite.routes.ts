import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import {
  getStats, getPregnancies, createPregnancy, updatePregnancy,
  getDeliveries, createDelivery, updateDelivery,
} from '../controllers/maternite.controller';

import { validate } from '../middlewares/validate.middleware';
import {
  createPregnancySchema, updatePregnancySchema,
  createDeliverySchema, updateDeliverySchema,
} from '../validators/care.validators';

const router = Router();
router.use(authenticate);

router.get('/stats',             authorize('admin','staff','doctor'), getStats);
router.get('/pregnancies',       authorize('admin','staff','doctor'), getPregnancies);
router.post('/pregnancies',      authorize('admin','staff'),          validate({ body: createPregnancySchema }), createPregnancy);
router.patch('/pregnancies/:id', authorize('admin','staff'),          validate({ body: updatePregnancySchema }), updatePregnancy);
router.get('/deliveries',        authorize('admin','staff','doctor'), getDeliveries);
router.post('/deliveries',       authorize('admin','staff'),          validate({ body: createDeliverySchema }), createDelivery);
router.patch('/deliveries/:id',  authorize('admin','staff'),          validate({ body: updateDeliverySchema }), updateDelivery);

export default router;
