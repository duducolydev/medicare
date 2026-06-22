export interface LandingStat { value: string; label: string }

export interface LandingDepartment {
  _id:          string;
  name:         string;
  icon:         string;
  description?: string;
  doctorCount:  number;
  isActive:     boolean;
}

export interface LandingDoctor {
  _id:           string;
  specialty:     string;
  experience:    number;
  rating:        number;
  ratingCount?:  number;
  photo?:        string;
  isAvailableNow: boolean;
  user:          { firstName: string; lastName: string };
}

export interface LandingTestimonial {
  _id:       string;
  name:      string;
  initials:  string;
  age?:      number;
  location?: string;
  since?:    string;
  content:   string;
  rating:    number;
  bgColor:   string;
}

export interface LandingBlogPost {
  _id:         string;
  title:       string;
  slug:        string;
  excerpt:     string;
  content?:    string;
  category:    string;
  coverImage?: string;
  author:      string;
  publishedAt?: string;
  readTime?:   number;
}

export interface LandingSettings {
  structureName:  string;
  structureType:  string;
  logo?:          string;
  slogan?:        string;
  address:        { street?: string; city: string; region?: string; country: string };
  phones:         string[];
  email:          string;
  modules:        { teleconsultation: boolean; portailPatient: boolean; urgences: boolean };
  landing?: {
    heroDescription?: string;
    heroStats?:       LandingStat[];
    aboutTitle?:      string;
    aboutText?:       string;
    ctaSubtitle?:     string;
    footerTagline?:   string;
  };
}

export interface LandingDoctorStat {
  name:     string;
  initials: string;
  photo:    string;
}

export interface LandingDoctorStats {
  availableNowCount:   number;
  availableNowDoctors: LandingDoctorStat[];
  avgRating:           number;
  totalRatingCount:    number;
}

export interface LandingData {
  settings:     LandingSettings;
  departments:  LandingDepartment[];
  doctors:      LandingDoctor[];
  testimonials: LandingTestimonial[];
  blogPosts:    LandingBlogPost[];
  doctorStats:  LandingDoctorStats;
}

export const DEFAULT_STATS: LandingStat[] = [
  { value: '60+',  label: 'Médecins'     },
  { value: '24/7', label: 'Urgences'     },
  { value: '15K+', label: 'Patients'     },
  { value: '98%',  label: 'Satisfaction' },
];

export const fetchLandingData = async (): Promise<LandingData> => {
  const res = await fetch('/api/v1/landing');
  if (!res.ok) throw new Error(`Landing fetch failed: ${res.status}`);
  return res.json();
};

export const fetchBlogPosts = async (): Promise<LandingBlogPost[]> => {
  const res = await fetch('/api/v1/blog?published=true');
  if (!res.ok) throw new Error(`Blog fetch failed: ${res.status}`);
  const data = await res.json();
  return data.blogPosts ?? [];
};

export const fetchBlogPost = async (slug: string): Promise<LandingBlogPost> => {
  const res = await fetch(`/api/v1/blog/${encodeURIComponent(slug)}`);
  if (!res.ok) throw new Error(`Blog post fetch failed: ${res.status}`);
  const data = await res.json();
  return data.blogPost;
};
