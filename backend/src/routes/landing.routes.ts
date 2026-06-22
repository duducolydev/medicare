import { Router } from 'express';
import { getLanding } from '../controllers/landing.controller';

const router = Router();

// Public — no auth required
router.get('/', getLanding);

export default router;
