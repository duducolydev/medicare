import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import {
  createInsurerSchema, updateInsurerSchema, simulateCoverageSchema,
  createClaimSchema, updateClaimSchema, settlementSchema, rejectLineSchema,
  closeClaimSchema, insurerIdParam, claimIdParam,
} from '../validators/finance.validators';
import {
  getInsurers, getInsurerById, createInsurer, updateInsurer, deleteInsurer,
  getInsuranceStats, simulateCoverage,
} from '../controllers/insurer.controller';
import {
  getClaims, getClaimable, getClaimById, createClaim, updateClaim,
  submitClaim, addSettlement, rejectLine, closeClaim, deleteClaim, downloadClaimPdf,
} from '../controllers/claim.controller';

const router = Router();
router.use(authenticate);

// ── Référentiel des organismes ────────────────────────────────────────────────
// Lecture ouverte au personnel soignant : le taux de prise en charge est
// nécessaire à l'admission et à la facturation.
router.get   ('/stats',            authorize('admin','staff'),          getInsuranceStats);
router.post  ('/simulate',         authorize('admin','staff','doctor'), validate({ body: simulateCoverageSchema }), simulateCoverage);
router.get   ('/insurers',         authorize('admin','staff','doctor'), getInsurers);
router.post  ('/insurers',         authorize('admin','staff'),          validate({ body: createInsurerSchema }), createInsurer);
router.get   ('/insurers/:id',     authorize('admin','staff'),          getInsurerById);
router.patch ('/insurers/:id',     authorize('admin','staff'),          validate({ params: insurerIdParam, body: updateInsurerSchema }), updateInsurer);
router.delete('/insurers/:id',     authorize('admin'),                  validate({ params: insurerIdParam }), deleteInsurer);

// ── Bordereaux de remboursement ───────────────────────────────────────────────
// /claimable avant /:id pour ne pas être pris pour un identifiant
router.get   ('/claims/claimable', authorize('admin','staff'), getClaimable);
router.get   ('/claims',           authorize('admin','staff'), getClaims);
router.post  ('/claims',           authorize('admin','staff'), validate({ body: createClaimSchema }), createClaim);
router.get   ('/claims/:id/pdf',   authorize('admin','staff'), downloadClaimPdf);
router.get   ('/claims/:id',       authorize('admin','staff'), getClaimById);
router.patch ('/claims/:id',       authorize('admin','staff'), validate({ params: claimIdParam, body: updateClaimSchema }), updateClaim);
router.post  ('/claims/:id/submit',      authorize('admin','staff'), submitClaim);
router.post  ('/claims/:id/settlements', authorize('admin','staff'), validate({ params: claimIdParam, body: settlementSchema }), addSettlement);
router.post  ('/claims/:id/reject',      authorize('admin','staff'), validate({ params: claimIdParam, body: rejectLineSchema }), rejectLine);
router.post  ('/claims/:id/close',       authorize('admin'),         validate({ params: claimIdParam, body: closeClaimSchema }), closeClaim);
router.delete('/claims/:id',             authorize('admin','staff'), deleteClaim);

export default router;
