import { Router } from 'express';
import {
  getAllStaff, getStaffById, createStaff, updateStaff,
  deleteStaff, reactivateStaff, uploadStaffAvatar, resendStaffEmail, getDrivers,
} from '../controllers/staff.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { uploadAvatar } from '../middlewares/upload.middleware';

const router = Router();

router.get ('/',                  authenticate, authorize('admin', 'doctor', 'staff'), getAllStaff);
router.post('/',                  authenticate, authorize('admin'),          createStaff);
router.get ('/:id',               authenticate, authorize('admin', 'staff'), getStaffById);
router.patch('/:id',              authenticate, authorize('admin'),          updateStaff);
router.delete('/:id',             authenticate, authorize('admin'),          deleteStaff);
router.patch('/:id/reactivate',   authenticate, authorize('admin'),          reactivateStaff);
router.post('/:id/avatar',        authenticate, authorize('admin'), uploadAvatar, uploadStaffAvatar);
router.post('/:id/resend-email',  authenticate, authorize('admin'),          resendStaffEmail);
router.get ('/drivers',           authenticate, authorize('admin','staff'),   getDrivers);

export default router;
