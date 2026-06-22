import { Request, Response, NextFunction } from 'express';
import { Testimonial } from '../models/testimonial.model';
import { AppError }    from '../middlewares/error.middleware';

export const getTestimonials = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const testimonials = await Testimonial.find().sort({ order: 1, createdAt: -1 });
    res.json({ testimonials });
  } catch (err) { next(err); }
};

export const createTestimonial = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const testimonial = await Testimonial.create(req.body);
    res.status(201).json({ testimonial });
  } catch (err) { next(err); }
};

export const updateTestimonial = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const testimonial = await Testimonial.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!testimonial) throw new AppError('Témoignage introuvable.', 404);
    res.json({ testimonial });
  } catch (err) { next(err); }
};

export const deleteTestimonial = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const testimonial = await Testimonial.findByIdAndDelete(req.params.id);
    if (!testimonial) throw new AppError('Témoignage introuvable.', 404);
    res.json({ message: 'Témoignage supprimé.' });
  } catch (err) { next(err); }
};
