import { Router } from 'express';
import { authenticate } from '../middlewares/auth.middleware';
import { authorize }    from '../middlewares/auth.middleware';
import { getAnalytics } from '../controllers/analytics.controller';

const router = Router();
router.use(authenticate);
router.get('/', authorize('admin', 'staff', 'doctor'), getAnalytics);

export default router;
