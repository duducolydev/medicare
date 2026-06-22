import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { getAuditLogs, getAuditStats } from '../controllers/audit.controller';

const router = Router();
router.use(authenticate, authorize('admin'));

router.get('/stats', getAuditStats);
router.get('/',      getAuditLogs);

export default router;
