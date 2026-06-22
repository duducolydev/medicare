import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { getEquipments, createEquipment, getEquipment, updateEquipment, addMaintenance, deleteEquipment, getStats } from '../controllers/equipment.controller';

const router = Router();
router.use(authenticate);

router.get('/stats',             authorize('admin'),                    getStats);
router.get('/',                  authorize('admin','staff','doctor'),   getEquipments);
router.post('/',                 authorize('admin','staff'),            createEquipment);
router.get('/:id',               authorize('admin','staff','doctor'),   getEquipment);
router.patch('/:id',             authorize('admin','staff'),            updateEquipment);
router.post('/:id/maintenance',  authorize('admin','staff'),            addMaintenance);
router.delete('/:id',            authorize('admin'),                    deleteEquipment);

export default router;
