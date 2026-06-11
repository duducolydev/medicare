import { Router } from 'express';
import { getAllDepartments, getDepartmentById, createDepartment, updateDepartment } from '../controllers/department.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';

const router = Router();
router.get('/', getAllDepartments);
router.get('/:id', getDepartmentById);
router.post('/', authenticate, authorize('admin'), createDepartment);
router.patch('/:id', authenticate, authorize('admin'), updateDepartment);
export default router;
