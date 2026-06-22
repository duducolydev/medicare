import { Router } from 'express';
import {
  getBlogPosts, getBlogPostBySlug, createBlogPost, updateBlogPost, deleteBlogPost,
} from '../controllers/blog.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';

const router = Router();

router.get('/',       getBlogPosts);       // public
router.get('/:slug',  getBlogPostBySlug);  // public
router.use(authenticate);
router.post('/',       authorize('admin'), createBlogPost);
router.patch('/:id',   authorize('admin'), updateBlogPost);
router.delete('/:id',  authorize('admin'), deleteBlogPost);

export default router;
