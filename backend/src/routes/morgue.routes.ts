import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { getBodies, admitBody, getBody, updateBody, releaseBody, transferBody, getStats } from '../controllers/morgue.controller';

const router = Router();
router.use(authenticate);

router.get('/stats',      authorize('admin'),                    getStats);
router.get('/',           authorize('admin', 'staff', 'doctor'), getBodies);
router.post('/',          authorize('admin', 'staff'),           admitBody);
router.get('/:id',        authorize('admin', 'staff', 'doctor'), getBody);
router.patch('/:id',      authorize('admin', 'staff'),           updateBody);
router.post('/:id/release',  authorize('admin', 'staff'),        releaseBody);
router.post('/:id/transfer', authorize('admin', 'staff'),        transferBody);

export default router;
