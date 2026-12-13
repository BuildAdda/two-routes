// Admin → Website Pages & Policies, Menus, Branding & SEO.
import { Router } from 'express';
import { StorefrontPage, getSetting, setSetting } from '@tworoutes/db';
import {
  PAGE_KINDS,
  brandingSchema,
  navigationSchema,
  storefrontPageSchema,
  type Branding,
  type Navigation,
  type StorefrontPageInput,
} from '@tworoutes/shared';
import { z } from 'zod';
import { audit } from '../../lib/audit';
import { importDocument } from '../../lib/docImport';
import { AppError, asyncHandler, escapeRegex, ok, query } from '../../lib/http';
import { uploadDocument } from '../../lib/media/upload';
import { checkCreatePage, checkDeletePage, checkUpdatePage } from '../../lib/pageRules';
import { clearPolicyVersions } from '../../lib/policies';
import { bust } from '../../lib/redis';
import { revalidateLater } from '../../lib/revalidate';
import { sanitizePage } from '../../lib/sanitize';
import { getBranding, getNavigation } from '../../lib/storefront';
import { currentUser, requireModule } from '../../middleware/auth';
import { validId, validate } from '../../middleware/validate';

export const storefrontRouter = Router();

const pageListQuery = z.object({
  q: z.string().trim().max(100).optional(),
  kind: z.enum(PAGE_KINDS).optional(),
});

async function afterPageChange(slugs: string[], kind: string): Promise<void> {
  await bust('cache:public:settings', 'cache:public:sitemap', ...slugs.map((s) => `cache:sfpage:${s}`));
  if (kind === 'policy') await clearPolicyVersions();
  revalidateLater(['pages', ...slugs.map((s) => `page:${s}`), ...(kind === 'policy' ? ['settings'] : [])]);
}

// ---------- Pages ----------
storefrontRouter.get(
  '/storefront/pages',
  requireModule('storefront'),
  validate(pageListQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { q, kind } = query<z.infer<typeof pageListQuery>>(req);
    const filter: Record<string, unknown> = {};
    if (kind) filter.kind = kind;
    if (q) {
      const rx = { $regex: escapeRegex(q), $options: 'i' };
      filter.$or = [{ title: rx }, { slug: rx }];
    }
    const pages = await StorefrontPage.find(filter)
      .sort({ kind: 1, slug: 1 })
      .select('slug kind title published inSitemap version effectiveDate updatedAt')
      .lean();
    ok(
      res,
      pages.map(({ _id, ...rest }) => ({ id: String(_id), ...rest })),
    );
  }),
);

storefrontRouter.get(
  '/storefront/pages/:id',
  requireModule('storefront'),
  validId(),
  asyncHandler(async (req, res) => {
    const page = await StorefrontPage.findById(req.params.id).lean();
    if (!page) throw AppError.notFound('Page');
    const { _id, ...rest } = page;
    ok(res, { id: String(_id), ...rest });
  }),
);

storefrontRouter.post(
  '/storefront/pages',
  requireModule('storefront'),
  validate(storefrontPageSchema),
  asyncHandler(async (req, res) => {
    const input = sanitizePage(req.body as StorefrontPageInput);
    const problem = checkCreatePage(input);
    if (problem) throw AppError.badRequest(problem);
    if (await StorefrontPage.exists({ slug: input.slug }))
      throw AppError.conflict(`A page with the address /${input.slug} already exists`);
    const page = await StorefrontPage.create({ ...input, updatedBy: currentUser(req).id });
    await audit(req, 'create', 'page', String(page._id), { slug: input.slug, kind: input.kind });
    await afterPageChange([input.slug], input.kind);
    ok(res, page.toJSON(), 201);
  }),
);

storefrontRouter.put(
  '/storefront/pages/:id',
  requireModule('storefront'),
  validId(),
  validate(storefrontPageSchema),
  asyncHandler(async (req, res) => {
    const input = sanitizePage(req.body as StorefrontPageInput);
    const existing = await StorefrontPage.findById(req.params.id).select('slug kind version').lean();
    if (!existing) throw AppError.notFound('Page');
    const problem = checkUpdatePage({ slug: existing.slug, kind: existing.kind ?? 'custom' }, input);
    if (problem) throw AppError.badRequest(problem);
    if (input.slug !== existing.slug && (await StorefrontPage.exists({ slug: input.slug }))) {
      throw AppError.conflict(`A page with the address /${input.slug} already exists`);
    }
    const unset: Record<string, 1> = {};
    for (const key of ['intro', 'heroImage', 'version', 'effectiveDate'] as const)
      if (input[key] === undefined) unset[key] = 1;
    const page = await StorefrontPage.findByIdAndUpdate(
      existing._id,
      {
        $set: { ...input, updatedBy: currentUser(req).id },
        ...(Object.keys(unset).length ? { $unset: unset } : {}),
      },
      { new: true },
    ).lean();
    if (!page) throw AppError.notFound('Page');
    await audit(req, 'update', 'page', String(existing._id), {
      slug: input.slug,
      ...(existing.version !== input.version
        ? { versionFrom: existing.version, versionTo: input.version }
        : {}),
    });
    await afterPageChange([...new Set([existing.slug, input.slug])], input.kind);
    ok(res, { ...page, id: String(page._id) });
  }),
);

storefrontRouter.delete(
  '/storefront/pages/:id',
  requireModule('storefront'),
  validId(),
  asyncHandler(async (req, res) => {
    const existing = await StorefrontPage.findById(req.params.id).select('slug kind').lean();
    if (!existing) throw AppError.notFound('Page');
    const problem = checkDeletePage({ slug: existing.slug, kind: existing.kind ?? 'custom' });
    if (problem) throw AppError.badRequest(problem);
    await StorefrontPage.deleteOne({ _id: existing._id });
    await audit(req, 'delete', 'page', String(existing._id), { slug: existing.slug });
    await afterPageChange([existing.slug], existing.kind ?? 'custom');
    ok(res, { deleted: true });
  }),
);

/** Word / PDF → sanitised HTML for the editor. Nothing is saved. */
const importHandler = asyncHandler(async (req, res) => {
  const file = req.file;
  if (!file) throw AppError.badRequest('Please choose a Word (.docx) or PDF file');
  const result = await importDocument(file);
  await audit(req, 'import', 'page', typeof req.params.id === 'string' ? req.params.id : undefined, {
    file: file.originalname,
    type: result.type,
  });
  ok(res, result);
});
storefrontRouter.post(
  '/storefront/pages/import',
  requireModule('storefront'),
  uploadDocument.single('file'),
  importHandler,
);
// Same thing under the page id (as written in the storefront.ts contract comment).
storefrontRouter.post(
  '/storefront/pages/:id/import',
  requireModule('storefront'),
  validId(),
  uploadDocument.single('file'),
  importHandler,
);

// ---------- Navigation & branding ----------
storefrontRouter.get(
  '/storefront/navigation',
  requireModule('navigation'),
  asyncHandler(async (_req, res) => ok(res, await getNavigation())),
);
storefrontRouter.put(
  '/storefront/navigation',
  requireModule('navigation'),
  validate(navigationSchema),
  asyncHandler(async (req, res) => {
    const saved = await setSetting('navigation', req.body as Navigation, currentUser(req).id);
    await bust('cache:public:settings');
    await audit(req, 'update', 'navigation');
    revalidateLater(['navigation', 'settings']);
    ok(res, saved);
  }),
);
storefrontRouter.get(
  '/storefront/branding',
  requireModule('navigation'),
  asyncHandler(async (_req, res) => ok(res, await getBranding())),
);
storefrontRouter.put(
  '/storefront/branding',
  requireModule('navigation'),
  validate(brandingSchema),
  asyncHandler(async (req, res) => {
    const before = await getSetting('branding');
    const saved = await setSetting('branding', req.body as Branding, currentUser(req).id);
    await bust('cache:public:settings');
    await audit(req, 'update', 'branding', undefined, {
      themeFrom: (before as { theme?: { key?: string } }).theme?.key,
      themeTo: (req.body as Branding).theme?.key,
    });
    revalidateLater(['branding', 'settings']);
    ok(res, saved);
  }),
);
