import { Router } from 'express';
import {
  getTestimonials, createTestimonial, updateTestimonial, deleteTestimonial,
} from '../controllers/testimonial.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';

const router = Router();

router.get('/', getTestimonials); // public
router.use(authenticate);
router.post('/',       authorize('admin'), createTestimonial);
router.patch('/:id',   authorize('admin'), updateTestimonial);
router.delete('/:id',  authorize('admin'), deleteTestimonial);

export default router;
