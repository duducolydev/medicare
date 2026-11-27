import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { getEquipments, createEquipment, getEquipment, updateEquipment, addMaintenance, deleteEquipment, getStats } from '../controllers/equipment.controller';

import { validate } from '../middlewares/validate.middleware';
import {
  createEquipmentSchema, updateEquipmentSchema, maintenanceSchema,
} from '../validators/logistics.validators';

const router = Router();
router.use(authenticate);

router.get('/stats',             authorize('admin','staff','doctor'),   getStats);
router.get('/',                  authorize('admin','staff','doctor'),   getEquipments);
router.post('/',                 authorize('admin','staff'),            validate({ body: createEquipmentSchema }), createEquipment);
router.get('/:id',               authorize('admin','staff','doctor'),   getEquipment);
router.patch('/:id',             authorize('admin','staff'),            validate({ body: updateEquipmentSchema }), updateEquipment);
router.post('/:id/maintenance',  authorize('admin','staff'),            validate({ body: maintenanceSchema }), addMaintenance);
router.delete('/:id',            authorize('admin'),                    deleteEquipment);

export default router;
