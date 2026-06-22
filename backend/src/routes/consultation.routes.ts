import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import {
  createConsultation,
  getConsultationByAppointment,
  getConsultations,
  rateConsultation,
  getDoctorRatings,
} from '../controllers/consultation.controller';

const router = Router();
router.use(authenticate);

router.get ('/list',                        authorize('admin', 'doctor', 'staff', 'patient'), getConsultations);
router.get ('/doctor/:doctorId/ratings',    authorize('admin', 'staff', 'doctor', 'patient'), getDoctorRatings);
router.get ('/',                            authorize('admin', 'doctor', 'staff'),             getConsultationByAppointment);
router.post('/',                            authorize('admin', 'doctor'),                      createConsultation);
router.post('/:id/rate',                    authorize('patient'),                              rateConsultation);

export default router;
