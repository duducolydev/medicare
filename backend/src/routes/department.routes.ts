import { Router } from 'express';
import { getAllDepartments, getDepartmentById, createDepartment, updateDepartment } from '../controllers/department.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { createDepartmentSchema, updateDepartmentSchema } from '../validators/hr.validators';

const router = Router();
router.get('/', getAllDepartments);
router.get('/:id', getDepartmentById);
router.post('/', authenticate, authorize('admin'), validate({ body: createDepartmentSchema }), createDepartment);
router.patch('/:id', authenticate, authorize('admin'), validate({ body: updateDepartmentSchema }), updateDepartment);
export default router;
