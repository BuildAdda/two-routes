import { Router } from 'express';
import {
  Banner,
  BlogPost,
  Faq,
  ProhibitedItem,
  Store,
  Template,
  getSetting,
  setSetting,
} from '@tworoutes/db';
import {
  MEDIA_FOLDERS,
  bannerSchema,
  blogPostSchema,
  faqSchema,
  prohibitedSchema,
  siteSettingsSchema,
  storeSchema,
  templateSchema,
  type MediaFolder,
} from '@tworoutes/shared';
import type { z } from 'zod';
import { audit } from '../../lib/audit';
import { AppError, asyncHandler, ok } from '../../lib/http';
import { uploadAsset } from '../../lib/media';
import { uploadMedia } from '../../lib/media/upload';
import { bust } from '../../lib/redis';
import { revalidateLater } from '../../lib/revalidate';
import { sanitizeRichHtml } from '../../lib/sanitize';
import { currentUser, requireAnyModule, requireModule } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { crudRouter } from './crud';
import { uploadedFiles } from '../helpers';

export const contentRouter = Router();

// ---------- CMS: blog, FAQs, stores ----------
// (v2.2: website pages + policies moved to /admin/storefront/pages)
contentRouter.use(
  '/cms/blog',
  crudRouter({
    model: BlogPost,
    schema: blogPostSchema,
    module: 'cms',
    entity: 'blog post',
    searchFields: ['title', 'slug', 'category'],
    cacheKeys: ['cache:public:sitemap'],
    revalidateTags: (doc) => ['blog', ...(doc?.slug ? [`blog:${String(doc.slug)}`] : [])],
    transform: (d) => {
      const clean: Record<string, unknown> = {
        ...d,
        body: sanitizeRichHtml(typeof d.body === 'string' ? d.body : ''),
      };
      return clean.published ? { ...clean, publishedAt: clean.publishedAt ?? new Date() } : clean;
    },
  }),
);
contentRouter.use(
  '/cms/faqs',
  crudRouter({
    model: Faq,
    schema: faqSchema,
    module: 'cms',
    entity: 'faq',
    searchFields: ['question', 'category'],
    cacheKeys: ['cache:faqs:*'],
    revalidateTags: ['faqs'],
    sort: { category: 1, order: 1 },
  }),
);
contentRouter.use(
  '/cms/stores',
  crudRouter({
    model: Store,
    schema: storeSchema,
    module: 'cms',
    entity: 'store',
    searchFields: ['name', 'category'],
    cacheKeys: ['cache:stores'],
    revalidateTags: ['stores'],
    sort: { order: 1, name: 1 },
  }),
);

// ---------- Prohibited items, templates, banners ----------
contentRouter.use(
  '/prohibited',
  crudRouter({
    model: ProhibitedItem,
    schema: prohibitedSchema,
    module: 'prohibited',
    entity: 'prohibited item',
    searchFields: ['name'],
    cacheKeys: ['cache:prohibited'],
    revalidateTags: ['prohibited', 'page:prohibited-items'],
    sort: { name: 1 },
  }),
);
contentRouter.use(
  '/templates',
  crudRouter({
    model: Template,
    schema: templateSchema,
    module: 'templates',
    entity: 'template',
    searchFields: ['key', 'subject'],
    cacheKeys: ['cache:template:*'],
    sort: { key: 1 },
  }),
);
contentRouter.use(
  '/banners',
  crudRouter({
    model: Banner,
    schema: bannerSchema,
    module: 'banners',
    entity: 'banner',
    searchFields: ['title'],
    cacheKeys: ['cache:banners:*'],
    revalidateTags: ['banners'],
    sort: { placement: 1, order: 1 },
  }),
);

// ---------- Image uploads (banners, blog, store logos) → media library ----------
// Kept for older admin screens; new screens use POST /admin/media with the image picker.
function legacyUpload(defaultFolder: MediaFolder) {
  return asyncHandler(async (req, res) => {
    const files = uploadedFiles(req);
    if (files.length === 0) throw AppError.badRequest('No image received');
    const requested = String((req.body as { folder?: string } | undefined)?.folder ?? '');
    const folder = (MEDIA_FOLDERS as readonly string[]).includes(requested)
      ? (requested as MediaFolder)
      : defaultFolder;
    const by = currentUser(req).id;
    const assets = [];
    // One at a time so derived names (-2, -3 ...) never collide.
    for (const f of files) {
      const alt =
        f.originalname
          .replace(/\.[a-z0-9]+$/i, '')
          .replace(/[-_]+/g, ' ')
          .trim()
          .slice(0, 160) || 'Image';
      // eslint-disable-next-line no-await-in-loop
      assets.push(
        await uploadAsset({
          buffer: f.buffer,
          originalName: f.originalname,
          folder,
          alt: alt.length >= 3 ? alt : `${alt} image`,
          uploadedBy: by,
        }),
      );
    }
    await audit(req, 'upload', 'media', undefined, { folder, count: assets.length });
    revalidateLater(['media']);
    ok(res, { urls: assets.map((a) => a.url), assets }, 201);
  });
}
contentRouter.post(
  '/uploads/images',
  requireModule('cms'),
  uploadMedia.array('files', 10),
  legacyUpload('blog'),
);
contentRouter.post(
  '/uploads/banners',
  requireModule('banners'),
  uploadMedia.array('files', 4),
  legacyUpload('banners'),
);

// ---------- Website details (address, phone, email shown on the site) ----------
contentRouter.get(
  '/settings/site',
  requireAnyModule('cms', 'navigation'),
  asyncHandler(async (_req, res) => ok(res, await getSetting('site'))),
);
contentRouter.put(
  '/settings/site',
  requireAnyModule('cms', 'navigation'),
  validate(siteSettingsSchema),
  asyncHandler(async (req, res) => {
    const saved = await setSetting(
      'site',
      req.body as z.infer<typeof siteSettingsSchema>,
      currentUser(req).id,
    );
    await bust('cache:public:settings');
    await audit(req, 'update', 'site-settings');
    revalidateLater(['settings', 'page:contact']);
    ok(res, saved);
  }),
);
