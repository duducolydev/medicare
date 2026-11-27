import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import {
  createPaymentSchema, refundSchema, openSessionSchema, cashMovementSchema,
  closeSessionSchema, paymentListQuery, paymentIdParam, sessionIdParam,
} from '../validators/finance.validators';
import {
  getPayments, getPaymentStats, getOutstanding, getPaymentById,
  createPayment, refund, getInvoicePayments, downloadReceipt,
} from '../controllers/payment.controller';
import {
  getCurrentSession, getSessions, getSessionById,
  openSession, addMovement, closeSession, downloadSessionReport,
} from '../controllers/cash-session.controller';

const router = Router();
router.use(authenticate);

// ── Caisse ────────────────────────────────────────────────────────────────────
// Déclarées avant /:id pour ne pas être interprétées comme un identifiant
router.get ('/cash-sessions/current',      authorize('admin','staff'), getCurrentSession);
router.post('/cash-sessions/open',         authorize('admin','staff'), validate({ body: openSessionSchema }), openSession);
router.get ('/cash-sessions',              authorize('admin','staff'), getSessions);
router.get ('/cash-sessions/:id/report',   authorize('admin','staff'), downloadSessionReport);
router.post('/cash-sessions/:id/movements',authorize('admin','staff'), validate({ params: sessionIdParam, body: cashMovementSchema }), addMovement);
router.post('/cash-sessions/:id/close',    authorize('admin','staff'), validate({ params: sessionIdParam, body: closeSessionSchema }), closeSession);
router.get ('/cash-sessions/:id',          authorize('admin','staff'), getSessionById);

// ── Encaissements ─────────────────────────────────────────────────────────────
router.get ('/stats',              authorize('admin','staff'),                      getPaymentStats);
router.get ('/outstanding',        authorize('admin','staff'),                      getOutstanding);
router.get ('/invoice/:invoiceId', authorize('admin','doctor','staff','patient'),   getInvoicePayments);
router.get ('/',                   authorize('admin','staff','patient'),            validate({ query: paymentListQuery }), getPayments);
router.post('/',                   authorize('admin','staff'),                      validate({ body: createPaymentSchema }), createPayment);
router.get ('/:id/receipt',        authorize('admin','staff','patient'),            downloadReceipt);
router.post('/:id/refund',         authorize('admin','staff'),                      validate({ params: paymentIdParam, body: refundSchema }), refund);
router.get ('/:id',                authorize('admin','staff','patient'),            getPaymentById);

export default router;
