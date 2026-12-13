import { Router } from 'express';
import { Banner, BlogPost, Faq, Lead, ProhibitedItem, Store, StorefrontPage, getSetting } from '@tworoutes/db';
import {
  BANNER_PLACEMENTS,
  contactSchema,
  objectId,
  paginationQuery,
  quoteInputSchema,
  type PaginationQuery,
} from '@tworoutes/shared';
import { z } from 'zod';
import { env, isMockPayments } from '../../config/env';
import { AppError, asyncHandler, escapeRegex, ok, paginated, query } from '../../lib/http';
import { getPublicLanes } from '../../lib/lanes';
import { getActiveRateCard, getFx, quote } from '../../lib/pricing';
import { sendEmail } from '../../lib/queue';
import { emitToAgents } from '../../lib/realtime';
import { cached } from '../../lib/redis';
import { escapeHtml } from '../../lib/sanitize';
import { getBranding, getNavigation, getPolicySummaries, getPublishedPage } from '../../lib/storefront';
import { formLimiter, quoteLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';

export const publicRouter = Router();

const SLUG_RX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Lower-cased slug from the URL, or null when it cannot be a real page/post address. */
function slugParam(value: string | undefined, maxLength = 80): string | null {
  const slug = (value ?? '').toLowerCase();
  return SLUG_RX.test(slug) && slug.length <= maxLength ? slug : null;
}

const bannerQuery = z.object({
  placement: z.enum(BANNER_PLACEMENTS, { errorMap: () => ({ message: 'Unknown placement' }) }).default('home_hero'),
});

/** Search text is optional and forgiving: non-strings are ignored, long text is cut. */
const faqQuery = z.object({
  q: z.unknown().transform((v) => (typeof v === 'string' ? v.trim().slice(0, 100) : '')),
});

publicRouter.get(
  '/settings',
  asyncHandler(async (_req, res) => {
    const data = await cached('cache:public:settings', 120, async () => {
      const [site, card, lanes, navigation, branding, policies] = await Promise.all([
        getSetting('site'),
        getActiveRateCard(),
        getPublicLanes(),
        getNavigation(),
        getBranding(),
        getPolicySummaries(),
      ]);
      return {
        site,
        services: (card.services ?? []).filter((s) => s.active),
        // Backward compatible list: destinations customers can get an online price for.
        countries: lanes.destinations.filter((d) => d.quotable).map((d) => ({ code: d.code, name: d.name, zone: d.zone })),
        payments: {
          mock: isMockPayments,
          razorpay: Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET),
          stripe: Boolean(env.STRIPE_SECRET_KEY),
        },
        lanes,
        navigation,
        branding,
        policies,
      };
    });
    ok(res, data);
  }),
);

publicRouter.get(
  '/lanes',
  asyncHandler(async (_req, res) => {
    ok(res, await getPublicLanes());
  }),
);

/** One active destination (ship-to country pages). 404 for inactive / unknown countries. */
publicRouter.get(
  '/destinations/:code',
  asyncHandler(async (req, res) => {
    const code = String(req.params.code ?? '').trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) throw AppError.notFound('Country');
    const lanes = await getPublicLanes();
    const dest = lanes.destinations.find((d) => d.code === code);
    if (!dest) throw AppError.notFound('Country');
    ok(res, dest);
  }),
);

publicRouter.get(
  '/storefront/pages/:slug',
  asyncHandler(async (req, res) => {
    const slug = slugParam(req.params.slug);
    if (!slug) throw AppError.notFound('Page');
    const page = await getPublishedPage(slug);
    if (!page) throw AppError.notFound('Page');
    ok(res, page);
  }),
);

publicRouter.get(
  '/banners',
  validate(bannerQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { placement } = query<z.infer<typeof bannerQuery>>(req);
    const banners = await cached(`cache:banners:${placement}`, 300, async () => {
      const now = new Date();
      return Banner.find({
        placement,
        active: true,
        $and: [
          { $or: [{ startAt: null }, { startAt: { $lte: now } }] },
          { $or: [{ endAt: null }, { endAt: { $gte: now } }] },
        ],
      })
        .sort({ order: 1, createdAt: -1 })
        .limit(10)
        .select('title subtitle ctaText ctaUrl imageDesktop imageMobile imageAlt autoScrollSec')
        .lean()
        // `alt` = admin alt text, falling back to the title.
        .then((rows) => rows.map(({ _id, ...rest }) => ({ id: String(_id), ...rest, alt: rest.imageAlt || rest.title })));
    });
    ok(res, banners);
  }),
);

publicRouter.post(
  '/banners/:id/click',
  asyncHandler(async (req, res) => {
    // Fire-and-forget counter: unknown ids are ignored, not an error.
    if (objectId.safeParse(req.params.id).success) await Banner.updateOne({ _id: req.params.id }, { $inc: { clicks: 1 } });
    ok(res, { tracked: true });
  }),
);

/** v2.1 alias kept for safety: same data as /storefront/pages/:slug plus `body` (rich text joined). */
publicRouter.get(
  '/pages/:slug',
  asyncHandler(async (req, res) => {
    const slug = slugParam(req.params.slug);
    if (!slug) throw AppError.notFound('Page');
    const page = await getPublishedPage(slug);
    if (!page) throw AppError.notFound('Page');
    const body = page.blocks
      .map((b) => {
        if (b.type === 'richText') return `${b.heading ? `<h2>${escapeHtml(b.heading)}</h2>` : ''}${b.html}`;
        if (b.type === 'imageText') return `<h2>${escapeHtml(b.heading)}</h2>${b.html}`;
        return '';
      })
      .filter(Boolean)
      .join('\n');
    ok(res, { ...page, body });
  }),
);

publicRouter.get(
  '/blog',
  validate(paginationQuery.extend({ category: paginationQuery.shape.status }), 'query'),
  asyncHandler(async (req, res) => {
    const { page, limit, q, category } = query<PaginationQuery & { category?: string }>(req);
    const filter: Record<string, unknown> = { published: true };
    if (category) filter.category = category;
    if (q) filter.title = { $regex: escapeRegex(q), $options: 'i' };
    const [items, total, categories] = await Promise.all([
      BlogPost.find(filter)
        .sort({ publishedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select('slug title excerpt coverImage category publishedAt')
        .lean(),
      BlogPost.countDocuments(filter),
      BlogPost.distinct('category', { published: true }),
    ]);
    ok(res, { ...paginated(items, total, page, limit), categories });
  }),
);

publicRouter.get(
  '/blog/:slug',
  asyncHandler(async (req, res) => {
    const slug = slugParam(req.params.slug, 200);
    const post = slug ? await BlogPost.findOne({ slug, published: true }).lean() : null;
    if (!post) throw AppError.notFound('Article');
    const related = await BlogPost.find({ published: true, category: post.category, _id: { $ne: post._id } })
      .sort({ publishedAt: -1 })
      .limit(3)
      .select('slug title excerpt coverImage publishedAt')
      .lean();
    ok(res, { post, related });
  }),
);

publicRouter.get(
  '/faqs',
  validate(faqQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { q } = query<z.infer<typeof faqQuery>>(req);
    const filter: Record<string, unknown> = { published: true };
    if (q) {
      const rx = { $regex: escapeRegex(q), $options: 'i' };
      filter.$or = [{ question: rx }, { answer: rx }];
    }
    const load = () => Faq.find(filter).sort({ category: 1, order: 1 }).select('question answer category').lean();
    // Only the full list is cached; searches go to the database.
    const faqs = q ? await load() : await cached('cache:faqs:all', 300, load);
    ok(res, faqs);
  }),
);

publicRouter.get(
  '/stores',
  asyncHandler(async (_req, res) => {
    const stores = await cached('cache:stores', 600, () =>
      Store.find({ published: true }).sort({ order: 1, name: 1 }).select('name url logo category').lean(),
    );
    ok(res, stores);
  }),
);

publicRouter.get(
  '/prohibited',
  asyncHandler(async (_req, res) => {
    const items = await cached('cache:prohibited', 600, () =>
      ProhibitedItem.find().sort({ level: 1, name: 1 }).select('name keywords countries level note').lean(),
    );
    ok(res, items);
  }),
);

publicRouter.get(
  '/fx',
  asyncHandler(async (_req, res) => {
    ok(res, await getFx());
  }),
);

/**
 * Calculator. 400 when the lane is not allowed (inactive, not a destination, same as origin).
 * Destinations without a zone return quotable=false + contactUs=true + message.
 */
publicRouter.post(
  '/quote',
  quoteLimiter,
  validate(quoteInputSchema),
  asyncHandler(async (req, res) => {
    const [result, fx] = await Promise.all([quote(req.body as z.infer<typeof quoteInputSchema>), getFx()]);
    const quotable = result.quotable !== false;
    ok(res, { quote: result, fx, quotable, contactUs: !quotable, message: result.message });
  }),
);

publicRouter.post(
  '/contact',
  formLimiter,
  validate(contactSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as z.infer<typeof contactSchema>;
    const [lead, routing] = await Promise.all([Lead.create({ ...input, source: input.source, ip: req.ip }), getSetting('routing')]);
    const forwardTo = input.source === 'support' ? routing.supportForwardTo : routing.contactForwardTo;
    const vars = {
      name: input.name,
      email: input.email,
      phone: input.phone ?? '-',
      subject: input.subject,
      message: input.message,
      source: input.source,
    };
    // Owner's personal email gets the message; customer gets an auto-reply.
    await Promise.all([
      sendEmail({ to: forwardTo, template: 'contact.owner', vars, replyTo: input.email }),
      sendEmail({ to: [input.email], template: 'contact.autoreply', vars }),
    ]);
    if (routing.alertOnNewLead) emitToAgents('lead:new', { id: String(lead._id), name: lead.name, subject: lead.subject });
    ok(res, { received: true }, 201);
  }),
);

/** Slugs for the web sitemap: blog posts, published pages (not noindex) and active destinations. */
publicRouter.get(
  '/sitemap',
  asyncHandler(async (_req, res) => {
    const data = await cached('cache:public:sitemap', 300, async () => {
      const [posts, pages, lanes] = await Promise.all([
        BlogPost.find({ published: true }).select('slug updatedAt').lean(),
        StorefrontPage.find({ published: true, inSitemap: { $ne: false }, 'seo.noIndex': { $ne: true } }).select('slug kind updatedAt').lean(),
        getPublicLanes(),
      ]);
      return {
        posts: posts.map((p) => ({ slug: p.slug, updatedAt: p.updatedAt })),
        pages: pages.map((p) => ({ slug: p.slug, kind: p.kind ?? 'custom', updatedAt: p.updatedAt })),
        destinations: lanes.destinations.map((d) => ({ code: d.code, name: d.name })),
      };
    });
    ok(res, data);
  }),
);
