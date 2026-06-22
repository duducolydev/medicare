import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { uploadImagingImage, validateImageFile } from '../middlewares/upload.middleware';
import {
  getExamTypes, createExamType, updateExamType, deleteExamType,
  getRequests, createRequest, getRequest,
  updateStatus, uploadExamImage, deleteExamImage, saveReport,
  cancelRequest, getPatientHistory,
} from '../controllers/imaging.controller';

const router = Router();
router.use(authenticate);

// ── Catalogue ─────────────────────────────────────────────────────────────────
router.get   ('/exam-types',     authorize('admin','doctor','staff','patient'), getExamTypes);
router.post  ('/exam-types',     authorize('admin'),                            createExamType);
router.patch ('/exam-types/:id', authorize('admin'),                            updateExamType);
router.delete('/exam-types/:id', authorize('admin'),                            deleteExamType);

// ── Historique patient (must precede /:id) ────────────────────────────────────
router.get('/patient/:patientId', authorize('admin','doctor','staff','patient'), getPatientHistory);

// ── Demandes ──────────────────────────────────────────────────────────────────
router.get   ('/requests',     authorize('admin','doctor','staff'), getRequests);
router.post  ('/requests',     authorize('admin','doctor','staff'), createRequest);
router.get   ('/requests/:id', authorize('admin','doctor','staff'), getRequest);
router.patch ('/requests/:id/status', authorize('admin','staff'),   updateStatus);
router.delete('/requests/:id',        authorize('admin'),           cancelRequest);

// ── Images ────────────────────────────────────────────────────────────────────
router.post  ('/requests/:id/exams/:examId/images',
  authorize('admin','staff'),
  uploadImagingImage, validateImageFile,
  uploadExamImage
);
router.delete('/requests/:id/exams/:examId/images/:imageIndex',
  authorize('admin','staff'),
  deleteExamImage
);

// ── Comptes-rendus ────────────────────────────────────────────────────────────
router.patch('/requests/:id/exams/:examId/report', authorize('admin','doctor','staff'), saveReport);

export default router;
