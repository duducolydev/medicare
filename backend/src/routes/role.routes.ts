import { Router } from 'express';
import { getRoles, createRole, updateRole, deleteRole, resetRoleToDefault } from '../controllers/role.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';

const router = Router();
router.get('/',           authenticate, getRoles);
router.post('/',          authenticate, authorize('admin'), createRole);
router.patch('/:id',      authenticate, authorize('admin'), updateRole);
router.delete('/:id',     authenticate, authorize('admin'), deleteRole);
router.post('/:id/reset', authenticate, authorize('admin'), resetRoleToDefault);
export default router;
