import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import {
  getStats, getSummary, getTransactions,
  createTransaction, updateTransaction, deleteTransaction,
} from '../controllers/accounting.controller';

import { validate } from '../middlewares/validate.middleware';
import {
  createTransactionSchema, updateTransactionSchema,
} from '../validators/finance.validators';

const router = Router();
router.use(authenticate);

router.get('/stats',        authorize('admin','staff'), getStats);
router.get('/summary',      authorize('admin','staff'), getSummary);
router.get('/',             authorize('admin','staff'), getTransactions);
router.post('/',            authorize('admin','staff'), validate({ body: createTransactionSchema }), createTransaction);
router.patch('/:id',        authorize('admin'),         validate({ body: updateTransactionSchema }), updateTransaction);
router.delete('/:id',       authorize('admin'),         deleteTransaction);

export default router;
