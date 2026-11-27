import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { uploadImagingImage, validateImageFile } from '../middlewares/upload.middleware';
import {
  getExamTypes, createExamType, updateExamType, deleteExamType,
  getRequests, createRequest, getRequest,
  updateStatus, uploadExamImage, deleteExamImage, saveReport,
  cancelRequest, getPatientHistory,
} from '../controllers/imaging.controller';

import { validate } from '../middlewares/validate.middleware';
import {
  createExamTypeSchema, updateExamTypeSchema, createImagingRequestSchema,
  imagingStatusSchema, imagingReportSchema, examParams, imageParams,
} from '../validators/imaging.validators';

const router = Router();
router.use(authenticate);

// ── Catalogue ─────────────────────────────────────────────────────────────────
router.get   ('/exam-types',     authorize('admin','doctor','staff','patient'), getExamTypes);
router.post  ('/exam-types',     authorize('admin'),                            validate({ body: createExamTypeSchema }), createExamType);
router.patch ('/exam-types/:id', authorize('admin'),                            validate({ body: updateExamTypeSchema }), updateExamType);
router.delete('/exam-types/:id', authorize('admin'),                            deleteExamType);

// ── Historique patient (must precede /:id) ────────────────────────────────────
router.get('/patient/:patientId', authorize('admin','doctor','staff','patient'), getPatientHistory);

// ── Demandes ──────────────────────────────────────────────────────────────────
router.get   ('/requests',     authorize('admin','doctor','staff'), getRequests);
router.post  ('/requests',     authorize('admin','doctor','staff'), validate({ body: createImagingRequestSchema }), createRequest);
router.get   ('/requests/:id', authorize('admin','doctor','staff'), getRequest);
router.patch ('/requests/:id/status', authorize('admin','staff'),   validate({ body: imagingStatusSchema }), updateStatus);
router.delete('/requests/:id',        authorize('admin'),           cancelRequest);

// ── Images ────────────────────────────────────────────────────────────────────
router.post  ('/requests/:id/exams/:examId/images',
  authorize('admin','staff'),
  validate({ params: examParams }),
  uploadImagingImage, validateImageFile,
  uploadExamImage
);
router.delete('/requests/:id/exams/:examId/images/:imageIndex',
  authorize('admin','staff'),
  validate({ params: imageParams }),
  deleteExamImage
);

// ── Comptes-rendus ────────────────────────────────────────────────────────────
router.patch('/requests/:id/exams/:examId/report', authorize('admin','doctor','staff'),
  validate({ params: examParams, body: imagingReportSchema }), saveReport);

export default router;
