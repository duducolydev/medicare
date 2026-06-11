import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { createConsultation, getConsultationByAppointment, getConsultations } from '../controllers/consultation.controller';

const router = Router();
router.use(authenticate);

router.get ('/list', authorize('admin', 'doctor', 'staff', 'patient'), getConsultations);      // doit précéder /
router.get ('/',     authorize('admin', 'doctor', 'staff'), getConsultationByAppointment);
router.post('/',     authorize('admin', 'doctor'),          createConsultation);

export default router;
