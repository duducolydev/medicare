import { Router } from 'express';
import {
  getAllDoctors, getDoctorById, createDoctor, updateDoctor,
  deleteDoctor, reactivateDoctor, resendDoctorEmail, getDoctorAvailability,
  getMyDoctorProfile, uploadMyDoctorPhoto, uploadDoctorPhoto,
} from '../controllers/doctor.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { uploadAvatar } from '../middlewares/upload.middleware';

const router = Router();

router.get ('/',                                   getAllDoctors);
router.get ('/me',        authenticate,            getMyDoctorProfile);
router.get ('/:id',                                getDoctorById);
router.get ('/:id/availability',                   getDoctorAvailability);
router.post('/',          authenticate, authorize('admin'),           createDoctor);
router.patch('/:id',      authenticate, authorize('admin', 'doctor'), updateDoctor);
router.delete('/:id',     authenticate, authorize('admin'),           deleteDoctor);
router.patch('/:id/reactivate', authenticate, authorize('admin'),     reactivateDoctor);
router.post('/:id/resend-email', authenticate, authorize('admin'),    resendDoctorEmail);
router.post('/me/photo',         authenticate,                          uploadAvatar, uploadMyDoctorPhoto);
router.post('/:id/photo',        authenticate, authorize('admin'),      uploadAvatar, uploadDoctorPhoto);

export default router;
