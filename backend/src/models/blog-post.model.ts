import mongoose, { Document, Schema } from 'mongoose';

export interface IBlogPost extends Document {
  title:        string;
  slug:         string;
  excerpt:      string;
  content?:     string;
  category:     string;
  coverImage?:  string;
  author:       string;
  isPublished:  boolean;
  publishedAt?: Date;
  readTime?:    number;
}

const blogPostSchema = new Schema<IBlogPost>(
  {
    title:       { type: String, required: true },
    slug:        { type: String, required: true, unique: true, lowercase: true },
    excerpt:     { type: String, required: true },
    content:     { type: String },
    category:    { type: String, required: true },
    coverImage:  { type: String },
    author:      { type: String, required: true },
    isPublished: { type: Boolean, default: false },
    publishedAt: { type: Date },
    readTime:    { type: Number, default: 3 },
  },
  { timestamps: true }
);

export const BlogPost = mongoose.model<IBlogPost>('BlogPost', blogPostSchema);
