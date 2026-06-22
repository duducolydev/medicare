import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import {
  getShifts, createShift, updateShift, deleteShift,
  getPlanningStaff, getWeekSummary,
} from '../controllers/planning.controller';

const router = Router();
router.use(authenticate);

// Données de référence pour le sélecteur de personnel
router.get('/staff',        authorize('admin', 'doctor', 'staff'), getPlanningStaff);
router.get('/shifts/week',  authorize('admin', 'doctor', 'staff'), getWeekSummary);

// Gardes
router.get   ('/shifts',     authorize('admin', 'doctor', 'staff'), getShifts);
router.post  ('/shifts',     authorize('admin', 'staff'),           createShift);
router.patch ('/shifts/:id', authorize('admin', 'staff'),           updateShift);
router.delete('/shifts/:id', authorize('admin'),                    deleteShift);

export default router;
