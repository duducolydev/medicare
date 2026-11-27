import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import {
  createInvoiceSchema, updateInvoiceSchema, markAsPaidSchema, invoiceIdParam,
} from '../validators/finance.validators';
import {
  getInvoices, getInvoiceStats, getInvoiceById,
  createInvoice, updateInvoice, sendInvoice, markAsPaid, cancelInvoice,
  getPatientInvoices, downloadInvoicePDF,
} from '../controllers/invoice.controller';

const router = Router();
router.use(authenticate);

// Stats must come before /:id to avoid being matched as an id
router.get   ('/invoices/stats',   authorize('admin','staff'),                       getInvoiceStats);
router.get   ('/invoices',         authorize('admin','doctor','staff'),               getInvoices);
router.post  ('/invoices',         authorize('admin','staff'),                        validate({ body: createInvoiceSchema }), createInvoice);
router.get   ('/invoices/:id/pdf', authorize('admin','doctor','staff','patient'),     downloadInvoicePDF);
router.get   ('/invoices/:id',     authorize('admin','doctor','staff'),               getInvoiceById);
router.patch ('/invoices/:id',     authorize('admin','staff'),                        validate({ params: invoiceIdParam, body: updateInvoiceSchema }), updateInvoice);
router.post  ('/invoices/:id/send',authorize('admin','staff'),                        sendInvoice);
router.post  ('/invoices/:id/pay', authorize('admin','staff'),                        validate({ params: invoiceIdParam, body: markAsPaidSchema }), markAsPaid);
router.delete('/invoices/:id',     authorize('admin'),                                cancelInvoice);
router.get   ('/patient/:patientId', authorize('admin','doctor','staff','patient'),   getPatientInvoices);

export default router;
