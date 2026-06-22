import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import {
  getStats, getRequests, createRequest, updateRequest, deleteRequest,
  getVehicles, createVehicle, updateVehicle, deleteVehicle, getDrivers,
} from '../controllers/transport.controller';

const router = Router();
router.use(authenticate);

router.get('/stats',           authorize('admin','staff'), getStats);
router.get('/requests',        authorize('admin','staff'), getRequests);
router.post('/requests',       authorize('admin','staff'), createRequest);
router.patch('/requests/:id',  authorize('admin','staff'), updateRequest);
router.delete('/requests/:id', authorize('admin'),         deleteRequest);

router.get('/vehicles',        authorize('admin','staff'), getVehicles);
router.post('/vehicles',       authorize('admin'),         createVehicle);
router.patch('/vehicles/:id',  authorize('admin'),         updateVehicle);
router.delete('/vehicles/:id', authorize('admin'),         deleteVehicle);

router.get('/drivers',         authorize('admin','staff'), getDrivers);

export default router;
