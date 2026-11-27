import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import {
  getIncidents, createIncident, getIncident, updateIncident,
  addAction, updateAction, deleteAction, getStats,
} from '../controllers/incident.controller';

import { validate } from '../middlewares/validate.middleware';
import {
  createIncidentSchema, updateIncidentSchema, createIncidentActionSchema,
  updateIncidentActionSchema, incidentActionParams,
} from '../validators/quality.validators';

const router = Router();
router.use(authenticate);

// Statistiques (admin)
router.get('/stats', authorize('admin','doctor','staff'), getStats);

// Incidents — tous les rôles connectés peuvent déclarer
router.get ('/',    authorize('admin','doctor','staff'), getIncidents);
router.post('/',    authorize('admin','doctor','staff'), validate({ body: createIncidentSchema }), createIncident);
router.get ('/:id', authorize('admin','doctor','staff'), getIncident);
router.patch('/:id', authorize('admin'),                 validate({ body: updateIncidentSchema }), updateIncident);

// Actions correctives
router.post  ('/:id/actions',           authorize('admin'),          validate({ body: createIncidentActionSchema }), addAction);
router.patch ('/:id/actions/:actionId', authorize('admin','staff'),  validate({ params: incidentActionParams, body: updateIncidentActionSchema }), updateAction);
router.delete('/:id/actions/:actionId', authorize('admin'),          validate({ params: incidentActionParams }), deleteAction);

export default router;
