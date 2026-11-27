import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import {
  getStats, getRequests, createRequest, updateRequest, deleteRequest,
  getVehicles, createVehicle, updateVehicle, deleteVehicle, getDrivers,
} from '../controllers/transport.controller';

import { validate } from '../middlewares/validate.middleware';
import {
  createTransportRequestSchema, updateTransportRequestSchema,
  createVehicleSchema, updateVehicleSchema,
} from '../validators/logistics.validators';

const router = Router();
router.use(authenticate);

router.get('/stats',           authorize('admin','staff','doctor'), getStats);
router.get('/requests',        authorize('admin','staff','doctor'), getRequests);
router.post('/requests',       authorize('admin','staff','doctor'), validate({ body: createTransportRequestSchema }), createRequest);
router.patch('/requests/:id',  authorize('admin','staff','doctor'), validate({ body: updateTransportRequestSchema }), updateRequest);
router.delete('/requests/:id', authorize('admin'),         deleteRequest);

router.get('/vehicles',        authorize('admin','staff','doctor'), getVehicles);
router.post('/vehicles',       authorize('admin'),         validate({ body: createVehicleSchema }), createVehicle);
router.patch('/vehicles/:id',  authorize('admin'),         validate({ body: updateVehicleSchema }), updateVehicle);
router.delete('/vehicles/:id', authorize('admin'),         deleteVehicle);

router.get('/drivers',         authorize('admin','staff','doctor'), getDrivers);

export default router;
