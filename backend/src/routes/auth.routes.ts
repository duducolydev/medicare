import { Router } from 'express';
import {
  register, login, logout, getMe, changePassword, updateMe, uploadMyAvatar,
  forgotPassword, resetPassword,
  setup2FA, enable2FA, disable2FA, verify2FA,
  getUsers, updateUser, getSocketToken,
} from '../controllers/auth.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { uploadAvatar, validateImageFile } from '../middlewares/upload.middleware';
import { authRateLimiter, passwordResetLimiter } from '../middlewares/rate-limit.middleware';
import { validate } from '../middlewares/validate.middleware';
import {
  registerSchema, loginSchema, forgotPasswordSchema, resetPasswordSchema,
  changePasswordSchema, updateMeSchema, updateUserSchema, totpSchema, userIdParam,
} from '../validators/auth.validators';

const router = Router();

// ── Auth publique ─────────────────────────────────────────────────────────────
router.post('/register',       authRateLimiter, validate({ body: registerSchema }), register);
router.post('/login',          authRateLimiter, validate({ body: loginSchema }), login);
router.post('/logout',         logout);
router.post('/forgot-password', passwordResetLimiter, validate({ body: forgotPasswordSchema }), forgotPassword);
router.post('/reset-password',  authRateLimiter, validate({ body: resetPasswordSchema }), resetPassword);

// ── 2FA — vérification code lors du login (ne nécessite pas d'être authentifié) ──
router.post('/2fa/verify', authRateLimiter, validate({ body: totpSchema }), verify2FA);

// ── Routes authentifiées ──────────────────────────────────────────────────────
router.get  ('/me',             authenticate, getMe);
router.get  ('/socket-token',   authenticate, getSocketToken);
router.patch('/me',             authenticate, validate({ body: updateMeSchema }), updateMe);
router.post ('/me/avatar',      authenticate, uploadAvatar, validateImageFile, uploadMyAvatar);
router.patch('/change-password',authenticate, validate({ body: changePasswordSchema }), changePassword);

// ── 2FA setup/enable/disable (nécessite d'être connecté) ─────────────────────
router.post('/2fa/setup',   authenticate, setup2FA);
router.post('/2fa/enable',  authenticate, validate({ body: totpSchema }), enable2FA);
router.post('/2fa/disable', authenticate, validate({ body: totpSchema }), disable2FA);

// ── Admin : gestion des utilisateurs ─────────────────────────────────────────
router.get   ('/users',     authenticate, authorize('admin'), getUsers);
router.patch ('/users/:id', authenticate, authorize('admin'), validate({ params: userIdParam, body: updateUserSchema }), updateUser);

export default router;
