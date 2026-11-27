import { Router } from 'express';
import { getSettings, updateSettings, updateModules } from '../controllers/settings.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { updateSettingsSchema, updateModulesSchema } from '../validators/platform.validators';

const router = Router();
router.get('/', getSettings);                                           // public — app startup
router.patch('/', authenticate, authorize('admin'), validate({ body: updateSettingsSchema }), updateSettings);
router.patch('/modules', authenticate, authorize('admin'), validate({ body: updateModulesSchema }), updateModules);
export default router;
