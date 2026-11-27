import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import {
  createRequestSchema, updateRequestSchema, refuseRequestSchema, cancelRequestSchema,
  depositSchema, admitSchema, requestListQuery, requestIdParam,
} from '../validators/admission.validators';
import {
  getRequests, getRequestStats, getRequestById, createRequest, updateRequest,
  approveRequest, refuseRequest, cancelRequest, registerDeposit, admitRequest,
  downloadTicket,
} from '../controllers/admission-request.controller';

const router = Router();
router.use(authenticate);

// Les médecins demandent et suivent les admissions ; le bureau des entrées
// (admin / personnel) tient les formalités, l'acompte et l'entrée effective.
router.get   ('/stats',                   authorize('admin','staff'),          getRequestStats);
router.get   ('/requests',                authorize('admin','staff','doctor'), validate({ query: requestListQuery }), getRequests);
router.post  ('/requests',                authorize('admin','staff','doctor'), validate({ body: createRequestSchema }), createRequest);
router.get   ('/requests/:id/ticket',     authorize('admin','staff'),          downloadTicket);
router.get   ('/requests/:id',            authorize('admin','staff','doctor'), getRequestById);
router.patch ('/requests/:id',            authorize('admin','staff'),          validate({ params: requestIdParam, body: updateRequestSchema }), updateRequest);
router.post  ('/requests/:id/approve',    authorize('admin','staff'),          approveRequest);
router.post  ('/requests/:id/refuse',     authorize('admin','staff'),          validate({ params: requestIdParam, body: refuseRequestSchema }), refuseRequest);
router.post  ('/requests/:id/deposit',    authorize('admin','staff'),          validate({ params: requestIdParam, body: depositSchema }), registerDeposit);
router.post  ('/requests/:id/admit',      authorize('admin','staff'),          validate({ params: requestIdParam, body: admitSchema }), admitRequest);
router.delete('/requests/:id',            authorize('admin','staff'),          validate({ params: requestIdParam, body: cancelRequestSchema }), cancelRequest);

export default router;
