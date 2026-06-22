import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { getRooms, getAvailableRooms, createRoom, updateRoom, deleteRoom } from '../controllers/room.controller';

const router = Router();

router.get('/available', authenticate, getAvailableRooms);
router.get('/',          authenticate, getRooms);
router.post('/',         authenticate, authorize('admin', 'staff'), createRoom);
router.patch('/:id',     authenticate, authorize('admin', 'staff'), updateRoom);
router.delete('/:id',    authenticate, authorize('admin'), deleteRoom);

export default router;
