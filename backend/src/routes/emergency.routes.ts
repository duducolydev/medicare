import { Router } from 'express';
import {
  createEmergency, getEmergencies, updateEmergency, deleteEmergency,
  getActiveLinkedPatients, promoteToPatient,
} from '../controllers/emergency.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';

import { validate } from '../middlewares/validate.middleware';
import {
  createEmergencySchema, updateEmergencySchema, convertEmergencySchema,
} from '../validators/clinical.validators';

const router = Router();

router.get ('/active-linked-patients', authenticate, authorize('admin','doctor','staff'), getActiveLinkedPatients);
router.get ('/',                       authenticate, authorize('admin','doctor','staff'), getEmergencies);
router.post('/',                       authenticate, authorize('admin','doctor','staff'), validate({ body: createEmergencySchema }), createEmergency);
router.patch('/:id',                   authenticate, authorize('admin','doctor','staff'), validate({ body: updateEmergencySchema }), updateEmergency);
router.post ('/:id/promote-to-patient', authenticate, authorize('admin','doctor','staff'), validate({ body: convertEmergencySchema }), promoteToPatient);
router.delete('/:id',                  authenticate, authorize('admin'),   deleteEmergency);

export default router;
