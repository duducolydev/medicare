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

import { validate } from '../middlewares/validate.middleware';
import {
  createAdmissionSchema, updateAdmissionSchema, dischargeSchema,
} from '../validators/clinical.validators';

const router = Router();

router.get('/stats',   authenticate, authorize('admin', 'doctor'), getAdmissionStats);
router.get('/',        authenticate, authorize('admin', 'doctor', 'staff'), getAdmissions);
router.post('/',       authenticate, authorize('admin', 'doctor', 'staff'), validate({ body: createAdmissionSchema }), createAdmission);
router.patch('/:id',   authenticate, authorize('admin', 'doctor', 'staff'), validate({ body: updateAdmissionSchema }), updateAdmission);
router.post('/:id/discharge', authenticate, authorize('admin', 'doctor'), validate({ body: dischargeSchema }), dischargeAdmission);
router.delete('/:id',  authenticate, authorize('admin'), deleteAdmission);

export default router;
