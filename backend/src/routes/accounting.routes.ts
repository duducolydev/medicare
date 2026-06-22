import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import {
  getStats, getSummary, getTransactions,
  createTransaction, updateTransaction, deleteTransaction,
} from '../controllers/accounting.controller';

const router = Router();
router.use(authenticate);

router.get('/stats',        authorize('admin','staff'), getStats);
router.get('/summary',      authorize('admin','staff'), getSummary);
router.get('/',             authorize('admin','staff'), getTransactions);
router.post('/',            authorize('admin','staff'), createTransaction);
router.patch('/:id',        authorize('admin'),         updateTransaction);
router.delete('/:id',       authorize('admin'),         deleteTransaction);

export default router;
