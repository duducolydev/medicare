import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import {
  getInterventions, createIntervention, getIntervention, updateIntervention, getStats,
  getRooms, createRoom, updateRoom, deleteRoom,
} from '../controllers/bloc.controller';

const router = Router();
router.use(authenticate);

// Salles d'opération (avant /:id pour éviter conflit de route)
router.get('/rooms',          authorize('admin','staff','doctor'),  getRooms);
router.post('/rooms',         authorize('admin'),                   createRoom);
router.patch('/rooms/:roomId',  authorize('admin'), updateRoom);
router.delete('/rooms/:roomId', authorize('admin'), deleteRoom);

// Stats (avant /:id)
router.get('/stats',  authorize('admin','staff','doctor'),  getStats);

// Interventions
router.get('/',       authorize('admin','staff','doctor'),  getInterventions);
router.post('/',      authorize('admin','staff'),           createIntervention);
router.get('/:id',    authorize('admin','staff','doctor'),  getIntervention);
router.patch('/:id',  authorize('admin','staff'),           updateIntervention);

export default router;
