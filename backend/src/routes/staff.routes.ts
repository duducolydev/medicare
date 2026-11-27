import { Router } from 'express';
import {
  getAllStaff, getStaffById, createStaff, updateStaff,
  deleteStaff, reactivateStaff, uploadStaffAvatar, resendStaffEmail, getDrivers,
} from '../controllers/staff.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { uploadAvatar } from '../middlewares/upload.middleware';
import { validate } from '../middlewares/validate.middleware';
import { createStaffSchema, updateStaffSchema } from '../validators/hr.validators';

const router = Router();

router.get ('/',                  authenticate, authorize('admin', 'doctor', 'staff'), getAllStaff);
router.post('/',                  authenticate, authorize('admin'),          validate({ body: createStaffSchema }), createStaff);
// /drivers doit précéder /:id, sinon « drivers » est interprété comme un identifiant
router.get ('/drivers',           authenticate, authorize('admin','staff'),   getDrivers);
router.get ('/:id',               authenticate, authorize('admin', 'staff'), getStaffById);
router.patch('/:id',              authenticate, authorize('admin'),          validate({ body: updateStaffSchema }), updateStaff);
router.delete('/:id',             authenticate, authorize('admin'),          deleteStaff);
router.patch('/:id/reactivate',   authenticate, authorize('admin'),          reactivateStaff);
router.post('/:id/avatar',        authenticate, authorize('admin'), uploadAvatar, uploadStaffAvatar);
router.post('/:id/resend-email',  authenticate, authorize('admin'),          resendStaffEmail);

export default router;
