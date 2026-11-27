import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { getBodies, admitBody, getBody, updateBody, releaseBody, transferBody, getStats, getPendingDeaths } from '../controllers/morgue.controller';

import { validate } from '../middlewares/validate.middleware';
import {
  admitBodySchema, updateBodySchema, releaseBodySchema, transferBodySchema,
} from '../validators/care.validators';

const router = Router();
router.use(authenticate);

router.get('/stats',      authorize('admin', 'staff', 'doctor'), getStats);
router.get('/pending-deaths', authorize('admin', 'staff', 'doctor'), getPendingDeaths);
router.get('/',           authorize('admin', 'staff', 'doctor'), getBodies);
router.post('/',          authorize('admin', 'staff'),           validate({ body: admitBodySchema }), admitBody);
router.get('/:id',        authorize('admin', 'staff', 'doctor'), getBody);
router.patch('/:id',      authorize('admin', 'staff'),           validate({ body: updateBodySchema }), updateBody);
router.post('/:id/release',  authorize('admin', 'staff'),        validate({ body: releaseBodySchema }), releaseBody);
router.post('/:id/transfer', authorize('admin', 'staff'),        validate({ body: transferBodySchema }), transferBody);

export default router;
