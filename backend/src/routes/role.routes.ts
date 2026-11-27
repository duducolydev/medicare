import { Router } from 'express';
import { getRoles, createRole, updateRole, deleteRole, resetRoleToDefault } from '../controllers/role.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { createRoleSchema, updateRoleSchema } from '../validators/platform.validators';

const router = Router();
router.get('/',           authenticate, authorize('admin', 'doctor', 'staff'), getRoles);
router.post('/',          authenticate, authorize('admin'), validate({ body: createRoleSchema }), createRole);
router.patch('/:id',      authenticate, authorize('admin'), validate({ body: updateRoleSchema }), updateRole);
router.delete('/:id',     authenticate, authorize('admin'), deleteRole);
router.post('/:id/reset', authenticate, authorize('admin'), resetRoleToDefault);
export default router;
