import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import {
  getIncidents, createIncident, getIncident, updateIncident,
  addAction, updateAction, deleteAction, getStats,
} from '../controllers/incident.controller';

const router = Router();
router.use(authenticate);

// Statistiques (admin)
router.get('/stats', authorize('admin'), getStats);

// Incidents — tous les rôles connectés peuvent déclarer
router.get ('/',    authorize('admin','doctor','staff'), getIncidents);
router.post('/',    authorize('admin','doctor','staff'), createIncident);
router.get ('/:id', authorize('admin','doctor','staff'), getIncident);
router.patch('/:id', authorize('admin'),                 updateIncident);

// Actions correctives
router.post  ('/:id/actions',           authorize('admin'),          addAction);
router.patch ('/:id/actions/:actionId', authorize('admin','staff'),  updateAction);
router.delete('/:id/actions/:actionId', authorize('admin'),          deleteAction);

export default router;
