import { Router } from 'express';
import { authenticate } from '../middlewares/auth.middleware';
import { uploadDocument } from '../middlewares/upload.middleware';
import {
  listDocuments,
  uploadPatientDocument,
  downloadDocument,
  deleteDocument,
  generatePdf,
} from '../controllers/document.controller';

const router = Router();

// Tous les rôles authentifiés (accès filtré dans le controller)
router.get( '/patient/:patientId',         authenticate, listDocuments);
router.post('/patient/:patientId/upload',  authenticate, uploadDocument, uploadPatientDocument);
router.get( '/:docId/download',            authenticate, downloadDocument);
router.delete('/:docId',                   authenticate, deleteDocument);
router.post('/generate',                   authenticate, generatePdf);

export default router;
