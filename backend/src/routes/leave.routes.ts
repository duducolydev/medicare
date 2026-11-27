import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import {
  getLeaveStats, getLeaveRequests, getCurrentLeaves,
  createLeaveRequest, updateLeaveRequest, updateLeaveStatus, deleteLeaveRequest,
  getMyLeaveBalance, getLeaveBalances,
} from '../controllers/leave.controller';

import { validate } from '../middlewares/validate.middleware';
import {
  createLeaveSchema, updateLeaveSchema, leaveStatusSchema,
} from '../validators/hr.validators';

const router = Router();
router.use(authenticate);

router.get('/stats',   authorize('admin', 'doctor', 'staff'), getLeaveStats);
router.get('/current', authorize('admin', 'doctor', 'staff'), getCurrentLeaves);

router.get('/balance',   authorize('admin', 'doctor', 'staff'), getMyLeaveBalance);
router.get('/balances',  authorize('admin', 'staff'),           getLeaveBalances);

router.get('/',           authorize('admin', 'doctor', 'staff'), getLeaveRequests);
router.post('/',          authorize('admin', 'doctor', 'staff'), validate({ body: createLeaveSchema }), createLeaveRequest);
router.patch('/:id',      authorize('admin', 'doctor', 'staff'), validate({ body: updateLeaveSchema }), updateLeaveRequest);
router.patch('/:id/status', authorize('admin'),                  validate({ body: leaveStatusSchema }), updateLeaveStatus);
router.delete('/:id',     authorize('admin'),                    deleteLeaveRequest);

export default router;
