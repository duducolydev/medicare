import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import {
  getLabTests, createLabTest, updateLabTest, deleteLabTest, permanentDeleteLabTest,
  getLabRequests, createLabRequest, getLabRequestById,
  updateLabRequest, saveTestResults, getPatientLabHistory, cancelLabRequest,
} from '../controllers/lab.controller';

import { validate } from '../middlewares/validate.middleware';
import {
  createLabRequestSchema, updateLabRequestSchema, labResultsSchema,
} from '../validators/clinical.validators';

const router = Router();
router.use(authenticate);

// ── Catalogue ─────────────────────────────────────────────────────────────────
router.get   ('/tests',     authorize('admin','doctor','staff','patient'), getLabTests);
router.post  ('/tests',     authorize('admin'),                            createLabTest);
router.patch ('/tests/:id', authorize('admin'),                            updateLabTest);
router.delete('/tests/:id',           authorize('admin'), deleteLabTest);
router.delete('/tests/:id/permanent', authorize('admin'), permanentDeleteLabTest);

// ── Historique patient (must precede /:id) ────────────────────────────────────
router.get('/patient/:patientId', authorize('admin','doctor','staff','patient'), getPatientLabHistory);

// ── Demandes ──────────────────────────────────────────────────────────────────
router.get   ('/requests',              authorize('admin','doctor','staff'), getLabRequests);
router.post  ('/requests',              authorize('admin','doctor','staff'), validate({ body: createLabRequestSchema }), createLabRequest);
router.get   ('/requests/:id',          authorize('admin','doctor','staff'), getLabRequestById);
router.patch ('/requests/:id',          authorize('admin','doctor','staff'), validate({ body: updateLabRequestSchema }), updateLabRequest);
router.post  ('/requests/:id/results',  authorize('admin','staff'),          validate({ body: labResultsSchema }), saveTestResults);
router.delete('/requests/:id',          authorize('admin'),                  cancelLabRequest);

export default router;
