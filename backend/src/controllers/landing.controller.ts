import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { Settings }   from '../models/settings.model';
import { Department } from '../models/department.model';
import { Doctor }     from '../models/doctor.model';
import { Testimonial } from '../models/testimonial.model';
import { BlogPost }    from '../models/blog-post.model';

export const getLanding = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const [settings, departments, testimonials, blogPosts] = await Promise.all([
      Settings.findOne().lean(),
      Department.find({ isActive: true }).lean(),
      Testimonial.find({ isActive: true }).sort({ order: 1, createdAt: -1 }).lean(),
      BlogPost.find({ isPublished: true }).sort({ publishedAt: -1 }).limit(3).lean(),
    ]);

    // Featured doctors from settings or fallback to top 4 by rating
    const featuredIds: mongoose.Types.ObjectId[] = (settings as any)?.landing?.featuredDoctors ?? [];
    let doctors;
    if (featuredIds.length > 0) {
      doctors = await Doctor.find({ _id: { $in: featuredIds } })
        .populate('user', 'firstName lastName')
        .lean();
    } else {
      doctors = await Doctor.find({})
        .sort({ rating: -1 })
        .limit(4)
        .populate('user', 'firstName lastName')
        .lean();
    }

    // Enrich departments with doctor count
    const deptIds = departments.map(d => d._id);
    const counts = await Doctor.aggregate([
      { $match: { department: { $in: deptIds } } },
      { $group: { _id: '$department', count: { $sum: 1 } } },
    ]);
    const countMap: Record<string, number> = {};
    counts.forEach(c => { countMap[c._id.toString()] = c.count; });

    const enrichedDepts = departments.map(d => ({
      ...d,
      doctorCount: countMap[(d._id as any).toString()] ?? 0,
    }));

    // Real-time stats for hero floating cards
    const [availableDoctors, ratingAgg] = await Promise.all([
      Doctor.find({ isAvailableNow: true })
        .populate('user', 'firstName lastName')
        .limit(5)
        .lean(),
      Doctor.aggregate([
        { $match: { ratingCount: { $gt: 0 } } },
        { $group: { _id: null, avgRating: { $avg: '$rating' }, totalCount: { $sum: '$ratingCount' } } },
      ]),
    ]);

    const doctorStats = {
      availableNowCount: availableDoctors.length,
      availableNowDoctors: availableDoctors.map(d => ({
        name:     `${(d.user as any).firstName ?? ''} ${(d.user as any).lastName ?? ''}`.trim(),
        initials: `${(d.user as any).firstName?.[0] ?? ''}${(d.user as any).lastName?.[0] ?? ''}`,
        photo:    d.photo || undefined,
      })),
      avgRating:        ratingAgg[0]?.avgRating   ?? 0,
      totalRatingCount: ratingAgg[0]?.totalCount  ?? 0,
    };

    res.json({ settings, departments: enrichedDepts, doctors, testimonials, blogPosts, doctorStats });
  } catch (err) {
    next(err);
  }
};
