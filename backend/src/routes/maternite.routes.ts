import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import {
  getStats, getPregnancies, createPregnancy, updatePregnancy,
  getDeliveries, createDelivery, updateDelivery,
} from '../controllers/maternite.controller';

const router = Router();
router.use(authenticate);

router.get('/stats',             authorize('admin','staff','doctor'), getStats);
router.get('/pregnancies',       authorize('admin','staff','doctor'), getPregnancies);
router.post('/pregnancies',      authorize('admin','staff'),          createPregnancy);
router.patch('/pregnancies/:id', authorize('admin','staff'),          updatePregnancy);
router.get('/deliveries',        authorize('admin','staff','doctor'), getDeliveries);
router.post('/deliveries',       authorize('admin','staff'),          createDelivery);
router.patch('/deliveries/:id',  authorize('admin','staff'),          updateDelivery);

export default router;
