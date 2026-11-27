import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { getRooms, getAvailableRooms, createRoom, updateRoom, deleteRoom } from '../controllers/room.controller';

import { validate } from '../middlewares/validate.middleware';
import { createRoomSchema, updateRoomSchema } from '../validators/clinical.validators';

const router = Router();

router.get('/available', authenticate, authorize('admin', 'doctor', 'staff'), getAvailableRooms);
router.get('/',          authenticate, authorize('admin', 'doctor', 'staff'), getRooms);
router.post('/',         authenticate, authorize('admin', 'staff'), validate({ body: createRoomSchema }), createRoom);
router.patch('/:id',     authenticate, authorize('admin', 'staff'), validate({ body: updateRoomSchema }), updateRoom);
router.delete('/:id',    authenticate, authorize('admin'), deleteRoom);

export default router;
