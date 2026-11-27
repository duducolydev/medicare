import { Router } from 'express';
import {
  getTestimonials, createTestimonial, updateTestimonial, deleteTestimonial,
} from '../controllers/testimonial.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { createTestimonialSchema, updateTestimonialSchema } from '../validators/platform.validators';

const router = Router();

router.get('/', getTestimonials); // public
router.use(authenticate);
router.post('/',       authorize('admin'), validate({ body: createTestimonialSchema }), createTestimonial);
router.patch('/:id',   authorize('admin'), validate({ body: updateTestimonialSchema }), updateTestimonial);
router.delete('/:id',  authorize('admin'), deleteTestimonial);

export default router;
