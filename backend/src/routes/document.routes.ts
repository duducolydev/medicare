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

import { validate } from '../middlewares/validate.middleware';
import {
  uploadDocumentSchema, generateDocumentSchema, documentPatientParam,
} from '../validators/platform.validators';

const router = Router();

// Tous les rôles authentifiés (accès filtré dans le controller)
router.get( '/patient/:patientId',         authenticate, listDocuments);
router.post('/patient/:patientId/upload',  authenticate, uploadDocument,
  validate({ params: documentPatientParam, body: uploadDocumentSchema }), uploadPatientDocument);
router.get( '/:docId/download',            authenticate, downloadDocument);
router.delete('/:docId',                   authenticate, deleteDocument);
router.post('/generate',                   authenticate, validate({ body: generateDocumentSchema }), generatePdf);

export default router;
