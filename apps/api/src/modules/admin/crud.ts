import { Router } from 'express';
import type { Model } from 'mongoose';
import { paginationQuery, type AdminModule, type PaginationQuery } from '@tworoutes/shared';
import type { ZodTypeAny } from 'zod';
import { audit } from '../../lib/audit';
import { AppError, asyncHandler, escapeRegex, ok, paginated, query } from '../../lib/http';
import { bust } from '../../lib/redis';
import { revalidateLater } from '../../lib/revalidate';
import { requireModule } from '../../middleware/auth';
import { validId, validate } from '../../middleware/validate';

interface CrudOptions {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  model: Model<any>;
  schema: ZodTypeAny;
  module: AdminModule;
  entity: string;
  searchFields: string[];
  sort?: Record<string, 1 | -1>;
  /** Redis keys/patterns to clear after any change (public pages read through cache). */
  cacheKeys?: string[];
  /** Web cache tags to revalidate after any change (e.g. ['banners']). */
  revalidateTags?: string[] | ((doc: Record<string, unknown> | null) => string[]);
  /** Adjust data before insert/update (e.g. set publishedAt). */
  transform?: (data: Record<string, unknown>) => Record<string, unknown>;
}

/** Standard list / get / create / update / delete for admin-managed content. */
export function crudRouter(opts: CrudOptions): Router {
  const router = Router();
  const { model, entity } = opts;
  const transform = opts.transform ?? ((d) => d);
  const afterChange = async (doc: Record<string, unknown> | null = null) => {
    await bust(...(opts.cacheKeys ?? []));
    const tags = typeof opts.revalidateTags === 'function' ? opts.revalidateTags(doc) : opts.revalidateTags;
    if (tags?.length) revalidateLater(tags);
  };
  router.use(requireModule(opts.module));

  router.get(
    '/',
    validate(paginationQuery, 'query'),
    asyncHandler(async (req, res) => {
      const { page, limit, q } = query<PaginationQuery>(req);
      const filter: Record<string, unknown> = {};
      if (q) {
        const rx = { $regex: escapeRegex(q), $options: 'i' };
        filter.$or = opts.searchFields.map((f) => ({ [f]: rx }));
      }
      const [items, total] = await Promise.all([
        model.find(filter).sort(opts.sort ?? { createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
        model.countDocuments(filter),
      ]);
      ok(res, paginated(items, total, page, limit));
    }),
  );

  router.get(
    '/:id',
    validId(),
    asyncHandler(async (req, res) => {
      const doc = await model.findById(req.params.id).lean();
      if (!doc) throw AppError.notFound(entity);
      ok(res, doc);
    }),
  );

  router.post(
    '/',
    validate(opts.schema),
    asyncHandler(async (req, res) => {
      const doc = await model.create(transform(req.body as Record<string, unknown>));
      await afterChange(doc.toObject() as Record<string, unknown>);
      await audit(req, 'create', entity, String(doc._id));
      ok(res, doc.toJSON(), 201);
    }),
  );

  router.put(
    '/:id',
    validId(),
    validate(opts.schema),
    asyncHandler(async (req, res) => {
      const doc = await model
        .findByIdAndUpdate(req.params.id, { $set: transform(req.body as Record<string, unknown>) }, { new: true, runValidators: true })
        .lean();
      if (!doc) throw AppError.notFound(entity);
      await afterChange(doc as Record<string, unknown>);
      await audit(req, 'update', entity, String(req.params.id));
      ok(res, doc);
    }),
  );

  router.delete(
    '/:id',
    validId(),
    asyncHandler(async (req, res) => {
      const existing = await model.findById(req.params.id).lean();
      const result = await model.deleteOne({ _id: req.params.id });
      if (result.deletedCount === 0) throw AppError.notFound(entity);
      await afterChange((existing ?? null) as Record<string, unknown> | null);
      await audit(req, 'delete', entity, String(req.params.id));
      ok(res, { deleted: true });
    }),
  );

  return router;
}
