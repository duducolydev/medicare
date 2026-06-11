import { Router } from 'express';
import { register, login, getMe, changePassword, updateMe, uploadMyAvatar } from '../controllers/auth.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { uploadAvatar } from '../middlewares/upload.middleware';
import { User } from '../models/user.model';

const router = Router();
router.post('/register', register);
router.post('/login', login);
router.get('/me', authenticate, getMe);
router.patch('/me', authenticate, updateMe);
router.post('/me/avatar', authenticate, uploadAvatar, uploadMyAvatar);
router.patch('/change-password', authenticate, changePassword);

// Liste du personnel (non-patients) pour l'onglet Utilisateurs des settings
router.get('/users', authenticate, authorize('admin'), async (req, res, next) => {
  try {
    const { search } = req.query;
    const filter: Record<string, unknown> = { role: { $ne: 'patient' } };
    if (search) { const re = new RegExp(String(search), 'i'); filter['$or'] = [{ firstName: re }, { lastName: re }, { email: re }]; }
    const users = await User.find(filter).select('-password').sort({ role: 1, lastName: 1 });
    res.json({ users });
  } catch (err) { next(err); }
});

router.patch('/users/:id', authenticate, authorize('admin'), async (req, res, next) => {
  try {
    const user = await User.findByIdAndUpdate(req.params.id, req.body, { new: true }).select('-password');
    res.json({ user });
  } catch (err) { next(err); }
});

export default router;
