import { Router } from 'express';
import {
  createEmergency, getEmergencies, updateEmergency, deleteEmergency,
  getActiveLinkedPatients, promoteToPatient,
} from '../controllers/emergency.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';

const router = Router();

router.get ('/active-linked-patients', authenticate,                       getActiveLinkedPatients);
router.get ('/',                       authenticate,                       getEmergencies);
router.post('/',                       authenticate,                       createEmergency);
router.patch('/:id',                   authenticate,                       updateEmergency);
router.post ('/:id/promote-to-patient', authenticate,                      promoteToPatient);
router.delete('/:id',                  authenticate, authorize('admin'),   deleteEmergency);

export default router;
