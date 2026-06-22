import { Request, Response, NextFunction } from 'express';
import sanitizeHtml from 'sanitize-html';
import { BlogPost } from '../models/blog-post.model';
import { AppError } from '../middlewares/error.middleware';

const ALLOWED_TAGS = ['h2', 'h3', 'p', 'ul', 'ol', 'li', 'strong', 'em', 'blockquote', 'a', 'br'];
const ALLOWED_ATTR: sanitizeHtml.IOptions['allowedAttributes'] = {
  a: ['href', 'target', 'rel'],
};

function sanitizeContent(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: ALLOWED_ATTR,
    allowedSchemes: ['https', 'http', 'mailto'],
    transformTags: {
      a: (_tagName, attribs) => ({
        tagName: 'a',
        attribs: { ...attribs, rel: 'noopener noreferrer' },
      }),
    },
  });
}

export const getBlogPosts = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const filter = req.query.published === 'true' ? { isPublished: true } : {};
    const blogPosts = await BlogPost.find(filter).select('-content').sort({ publishedAt: -1, createdAt: -1 });
    res.json({ blogPosts });
  } catch (err) { next(err); }
};

export const getBlogPostBySlug = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const blogPost = await BlogPost.findOne({ slug: req.params.slug, isPublished: true });
    if (!blogPost) throw new AppError('Article introuvable.', 404);
    res.json({ blogPost });
  } catch (err) { next(err); }
};

export const createBlogPost = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (req.body.isPublished && !req.body.publishedAt) req.body.publishedAt = new Date();
    if (req.body.content) req.body.content = sanitizeContent(req.body.content);
    const blogPost = await BlogPost.create(req.body);
    res.status(201).json({ blogPost });
  } catch (err) { next(err); }
};

export const updateBlogPost = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (req.body.isPublished && !req.body.publishedAt) req.body.publishedAt = new Date();
    if (req.body.content) req.body.content = sanitizeContent(req.body.content);
    const blogPost = await BlogPost.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!blogPost) throw new AppError('Article introuvable.', 404);
    res.json({ blogPost });
  } catch (err) { next(err); }
};

export const deleteBlogPost = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const blogPost = await BlogPost.findByIdAndDelete(req.params.id);
    if (!blogPost) throw new AppError('Article introuvable.', 404);
    res.json({ message: 'Article supprimé.' });
  } catch (err) { next(err); }
};
