import { Router } from 'express';
import { getSettings, updateSettings, updateModules } from '../controllers/settings.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';

const router = Router();
router.get('/', getSettings);                                           // public — app startup
router.patch('/', authenticate, authorize('admin'), updateSettings);
router.patch('/modules', authenticate, authorize('admin'), updateModules);
export default router;
