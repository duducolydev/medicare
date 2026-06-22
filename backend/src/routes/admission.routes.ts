import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import {
  getAdmissionStats,
  getAdmissions,
  createAdmission,
  updateAdmission,
  dischargeAdmission,
  deleteAdmission,
} from '../controllers/admission.controller';

const router = Router();

router.get('/stats',   authenticate, authorize('admin', 'doctor'), getAdmissionStats);
router.get('/',        authenticate, getAdmissions);
router.post('/',       authenticate, authorize('admin', 'doctor', 'staff'), createAdmission);
router.patch('/:id',   authenticate, authorize('admin', 'doctor', 'staff'), updateAdmission);
router.post('/:id/discharge', authenticate, authorize('admin', 'doctor'), dischargeAdmission);
router.delete('/:id',  authenticate, authorize('admin'), deleteAdmission);

export default router;
