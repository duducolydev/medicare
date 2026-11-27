import { Router } from 'express';
import {
  getBlogPosts, getBlogPostBySlug, createBlogPost, updateBlogPost, deleteBlogPost,
} from '../controllers/blog.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { createBlogPostSchema, updateBlogPostSchema } from '../validators/platform.validators';

const router = Router();

router.get('/',       getBlogPosts);       // public
router.get('/:slug',  getBlogPostBySlug);  // public
router.use(authenticate);
router.post('/',       authorize('admin'), validate({ body: createBlogPostSchema }), createBlogPost);
router.patch('/:id',   authorize('admin'), validate({ body: updateBlogPostSchema }), updateBlogPost);
router.delete('/:id',  authorize('admin'), deleteBlogPost);

export default router;
