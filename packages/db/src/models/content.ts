import { BANNER_PLACEMENTS } from '@tworoutes/shared';
import { Schema } from 'mongoose';
import { baseOptions, getModel } from '../base';

const seo = { title: { type: String, trim: true }, description: { type: String, trim: true } };

const blogPostSchema = new Schema({
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  title: { type: String, required: true, trim: true },
  excerpt: { type: String, required: true, trim: true },
  body: { type: String, default: '' },
  coverImage: String,
  coverAlt: String,
  category: { type: String, required: true, trim: true, index: true },
  tags: { type: [String], default: [] },
  seo,
  published: { type: Boolean, default: false, index: true },
  publishedAt: Date,
  author: { type: Schema.Types.ObjectId, ref: 'User' },
}, baseOptions);
blogPostSchema.index({ title: 'text', excerpt: 'text', body: 'text' });
// Public blog list: published, newest first.
blogPostSchema.index({ published: 1, publishedAt: -1 });
export const BlogPost = getModel('BlogPost', blogPostSchema);

const faqSchema = new Schema({
  question: { type: String, required: true, trim: true },
  answer: { type: String, required: true, trim: true },
  category: { type: String, required: true, trim: true, index: true },
  order: { type: Number, default: 0, min: 0 },
  published: { type: Boolean, default: true },
}, baseOptions);
faqSchema.index({ question: 'text', answer: 'text' });
faqSchema.index({ category: 1, order: 1 });
export const Faq = getModel('Faq', faqSchema);

const storeSchema = new Schema({
  name: { type: String, required: true, trim: true },
  url: { type: String, required: true, trim: true },
  logo: { type: String, trim: true },
  category: { type: String, required: true, trim: true, index: true },
  order: { type: Number, default: 0, min: 0 },
  published: { type: Boolean, default: true },
}, baseOptions);
storeSchema.index({ published: 1, order: 1, name: 1 });
export const Store = getModel('Store', storeSchema);

const prohibitedSchema = new Schema({
  name: { type: String, required: true, trim: true },
  keywords: { type: [String], default: [] },
  countries: { type: [String], default: ['*'] },
  level: { type: String, enum: ['block', 'warn'], default: 'block' },
  note: { type: String, trim: true },
}, baseOptions);
export const ProhibitedItem = getModel('ProhibitedItem', prohibitedSchema);

const bannerSchema = new Schema({
  title: { type: String, required: true, trim: true },
  subtitle: { type: String, trim: true },
  ctaText: { type: String, trim: true },
  ctaUrl: { type: String, trim: true },
  imageDesktop: { type: String, required: true, trim: true },
  imageMobile: { type: String, required: true, trim: true },
  imageAlt: { type: String, trim: true },
  placement: { type: String, enum: BANNER_PLACEMENTS, required: true, index: true },
  startAt: Date,
  endAt: Date,
  order: { type: Number, default: 0, min: 0 },
  autoScrollSec: { type: Number, default: 5, min: 0, max: 60 },
  active: { type: Boolean, default: true },
  clicks: { type: Number, default: 0, min: 0 },
}, baseOptions);
// Live banners per placement, in order.
bannerSchema.index({ placement: 1, active: 1, order: 1 });
export const Banner = getModel('Banner', bannerSchema);

const templateSchema = new Schema({
  key: { type: String, required: true, trim: true },
  channel: { type: String, enum: ['email', 'whatsapp'], required: true },
  subject: { type: String, trim: true },
  body: { type: String, required: true },
  active: { type: Boolean, default: true },
}, baseOptions);
templateSchema.index({ key: 1, channel: 1 }, { unique: true });
export const Template = getModel('Template', templateSchema);
