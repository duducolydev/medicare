import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import {
  createConsultation,
  getConsultationByAppointment,
  getConsultations,
  rateConsultation,
  getDoctorRatings,
} from '../controllers/consultation.controller';

import { validate } from '../middlewares/validate.middleware';
import { createConsultationSchema, ratingSchema } from '../validators/clinical.validators';

const router = Router();
router.use(authenticate);

router.get ('/list',                        authorize('admin', 'doctor', 'staff', 'patient'), getConsultations);
router.get ('/doctor/:doctorId/ratings',    authorize('admin', 'staff', 'doctor', 'patient'), getDoctorRatings);
router.get ('/',                            authorize('admin', 'doctor', 'staff'),             getConsultationByAppointment);
router.post('/',                            authorize('admin', 'doctor'),                      validate({ body: createConsultationSchema }), createConsultation);
router.post('/:id/rate',                    authorize('patient'),                              validate({ body: ratingSchema }), rateConsultation);

export default router;
