import mongoose, { Document, Schema } from 'mongoose';

export interface ITestimonial extends Document {
  name:      string;
  initials:  string;
  age?:      number;
  location?: string;
  since?:    string;
  content:   string;
  rating:    number;
  bgColor:   string;
  isActive:  boolean;
  order:     number;
}

const testimonialSchema = new Schema<ITestimonial>(
  {
    name:     { type: String, required: true },
    initials: { type: String, required: true },
    age:      { type: Number },
    location: { type: String },
    since:    { type: String },
    content:  { type: String, required: true },
    rating:   { type: Number, default: 5, min: 1, max: 5 },
    bgColor:  { type: String, default: 'var(--sky-100)' },
    isActive: { type: Boolean, default: true },
    order:    { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const Testimonial = mongoose.model<ITestimonial>('Testimonial', testimonialSchema);
