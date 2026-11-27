import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import {
  previewReportSchema, createReportSchema, reportListQuery, reportIdParam,
} from '../validators/admission.validators';
import {
  getTemplates, previewReport, createReport, getReports, getReportById,
  deleteReport, downloadPdf, downloadCsv,
} from '../controllers/report.controller';

const router = Router();
router.use(authenticate);

// Les médecins consultent les rapports d'activité ; seuls l'admin et le
// personnel administratif en archivent et en suppriment.
router.get   ('/templates',   authorize('admin','staff','doctor'), getTemplates);
router.post  ('/preview',     authorize('admin','staff','doctor'), validate({ body: previewReportSchema }), previewReport);
router.get   ('/',            authorize('admin','staff','doctor'), validate({ query: reportListQuery }), getReports);
router.post  ('/',            authorize('admin','staff'),          validate({ body: createReportSchema }), createReport);
router.get   ('/:id/pdf',     authorize('admin','staff','doctor'), downloadPdf);
router.get   ('/:id/csv',     authorize('admin','staff','doctor'), downloadCsv);
router.get   ('/:id',         authorize('admin','staff','doctor'), getReportById);
router.delete('/:id',         authorize('admin'),                  validate({ params: reportIdParam }), deleteReport);

export default router;
