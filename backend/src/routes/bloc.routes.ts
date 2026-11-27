import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import {
  getInterventions, createIntervention, getIntervention, updateIntervention, getStats,
  getRooms, createRoom, updateRoom, deleteRoom,
} from '../controllers/bloc.controller';

import { validate } from '../middlewares/validate.middleware';
import {
  createOperatingRoomSchema, updateOperatingRoomSchema,
  createInterventionSchema, updateInterventionSchema, operatingRoomIdParam,
} from '../validators/care.validators';

const router = Router();
router.use(authenticate);

// Salles d'opération (avant /:id pour éviter conflit de route)
router.get('/rooms',          authorize('admin','staff','doctor'),  getRooms);
router.post('/rooms',         authorize('admin'),                   validate({ body: createOperatingRoomSchema }), createRoom);
router.patch('/rooms/:roomId',  authorize('admin'), validate({ params: operatingRoomIdParam, body: updateOperatingRoomSchema }), updateRoom);
router.delete('/rooms/:roomId', authorize('admin'), validate({ params: operatingRoomIdParam }), deleteRoom);

// Stats (avant /:id)
router.get('/stats',  authorize('admin','staff','doctor'),  getStats);

// Interventions
router.get('/',       authorize('admin','staff','doctor'),  getInterventions);
router.post('/',      authorize('admin','staff'),           validate({ body: createInterventionSchema }), createIntervention);
router.get('/:id',    authorize('admin','staff','doctor'),  getIntervention);
router.patch('/:id',  authorize('admin','staff'),           validate({ body: updateInterventionSchema }), updateIntervention);

export default router;
