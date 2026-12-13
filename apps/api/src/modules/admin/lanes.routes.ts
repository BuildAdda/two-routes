// Admin → Shipping Countries (owner only). Which countries parcels leave from / go to.
import { Router } from 'express';
import { LaneCountry } from '@tworoutes/db';
import {
  countryName,
  laneBulkSchema,
  laneCountrySchema,
  laneListQuery,
  validateLaneRules,
  type LaneBulkInput,
  type LaneCountryInput,
  type LaneLike,
} from '@tworoutes/shared';
import type { z } from 'zod';
import { audit } from '../../lib/audit';
import { AppError, asyncHandler, escapeRegex, ok, query } from '../../lib/http';
import { clearLanesCache } from '../../lib/lanes';
import { revalidateLater } from '../../lib/revalidate';
import { currentUser, requireModule, requireRole } from '../../middleware/auth';
import { validId, validate } from '../../middleware/validate';

export const lanesRouter = Router();
lanesRouter.use('/lanes', requireModule('lanes'), requireRole('owner'));

const laneUpdateSchema = laneCountrySchema.partial();

async function allLanes(): Promise<(LaneLike & { id: string })[]> {
  const rows = await LaneCountry.find().select('code name isOrigin isDestination zone active order').lean();
  return rows.map((r) => ({
    id: String(r._id),
    code: r.code,
    name: r.name,
    isOrigin: r.isOrigin,
    isDestination: r.isDestination,
    zone: r.zone,
    active: r.active,
    order: r.order,
  }));
}

/** Runs the lane rules on the list as it would be after the change; 400 if broken. */
function assertRules(next: LaneLike[]): void {
  const errors = validateLaneRules(next);
  if (errors.length > 0) throw AppError.badRequest(errors[0] ?? 'Invalid change', { lanes: errors });
}

async function afterChange(): Promise<void> {
  await clearLanesCache();
  revalidateLater(['lanes', 'settings', 'pages', 'page:ship-to', 'page:rates']);
}

lanesRouter.get(
  '/lanes',
  validate(laneListQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { q, role, active } = query<z.infer<typeof laneListQuery>>(req);
    const filter: Record<string, unknown> = {};
    if (role === 'origin') filter.isOrigin = true;
    if (role === 'destination') filter.isDestination = true;
    if (active !== undefined) filter.active = active;
    if (q) {
      const rx = { $regex: escapeRegex(q), $options: 'i' };
      filter.$or = [{ name: rx }, { code: rx }, { zone: rx }];
    }
    const items = await LaneCountry.find(filter).sort({ order: 1, name: 1 }).lean();
    ok(
      res,
      items.map(({ _id, ...rest }) => ({ id: String(_id), ...rest })),
    );
  }),
);

lanesRouter.post(
  '/lanes',
  validate(laneCountrySchema),
  asyncHandler(async (req, res) => {
    const input = req.body as LaneCountryInput;
    const [taken, lanes] = await Promise.all([LaneCountry.exists({ code: input.code }), allLanes()]);
    if (taken) throw AppError.conflict(`${countryName(input.code)} is already in the list`);
    assertRules([...lanes, input]);
    const doc = await LaneCountry.create({ ...input, updatedBy: currentUser(req).id });
    await audit(req, 'create', 'lane', input.code, {
      isOrigin: input.isOrigin,
      isDestination: input.isDestination,
      zone: input.zone,
    });
    await afterChange();
    ok(res, doc.toJSON(), 201);
  }),
);

lanesRouter.put(
  '/lanes/:id',
  validId(),
  validate(laneUpdateSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as Partial<LaneCountryInput>;
    const [existing, lanes] = await Promise.all([LaneCountry.findById(req.params.id).lean(), allLanes()]);
    if (!existing) throw AppError.notFound('Country');
    if (input.code && input.code !== existing.code && (await LaneCountry.exists({ code: input.code }))) {
      throw AppError.conflict(`${countryName(input.code)} is already in the list`);
    }
    assertRules(lanes.map((l) => (l.id === String(existing._id) ? { ...l, ...input } : l)));
    // Empty zone / note from the form clears the field.
    const unset: Record<string, 1> = {};
    if ('zone' in (req.body as object) && !input.zone) unset.zone = 1;
    if ('note' in (req.body as object) && !input.note) unset.note = 1;
    // Never $set a field that is being $unset (Mongo rejects the conflict); empty strings mean "clear".
    const set = Object.fromEntries(
      Object.entries({ ...input, updatedBy: currentUser(req).id }).filter(
        ([k, v]) => v !== undefined && v !== '' && !(k in unset),
      ),
    );
    const doc = await LaneCountry.findByIdAndUpdate(
      existing._id,
      { $set: set, ...(Object.keys(unset).length ? { $unset: unset } : {}) },
      { new: true, runValidators: true },
    ).lean();
    if (!doc) throw AppError.notFound('Country');
    await audit(req, 'update', 'lane', existing.code, input as Record<string, unknown>);
    await afterChange();
    ok(res, doc);
  }),
);

lanesRouter.delete(
  '/lanes/:id',
  validId(),
  asyncHandler(async (req, res) => {
    const existing = await LaneCountry.findById(req.params.id).lean();
    if (!existing) throw AppError.notFound('Country');
    assertRules((await allLanes()).filter((l) => l.id !== String(existing._id)));
    await LaneCountry.deleteOne({ _id: existing._id });
    await audit(req, 'delete', 'lane', existing.code);
    await afterChange();
    ok(res, { deleted: true });
  }),
);

/** Switch many countries at once, e.g. turn on all of Europe as destinations. */
lanesRouter.post(
  '/lanes/bulk',
  validate(laneBulkSchema),
  asyncHandler(async (req, res) => {
    const { codes, set } = req.body as LaneBulkInput;
    const wanted = new Set(codes);
    const lanes = await allLanes();
    const missing = codes.filter((c) => !lanes.some((l) => l.code === c));
    if (missing.length > 0) throw AppError.badRequest(`Unknown countries: ${missing.join(', ')}`);
    const changes = Object.fromEntries(Object.entries(set).filter(([, v]) => v !== undefined));
    assertRules(lanes.map((l) => (wanted.has(l.code) ? { ...l, ...changes } : l)));
    const update: Record<string, unknown> = { $set: { ...changes, updatedBy: currentUser(req).id } };
    if (set.zone === '') {
      delete (update.$set as Record<string, unknown>).zone;
      update.$unset = { zone: 1 };
    }
    const result = await LaneCountry.updateMany({ code: { $in: codes } }, update);
    await audit(req, 'bulk-update', 'lane', undefined, { codes, set });
    await afterChange();
    ok(res, { matched: result.matchedCount, modified: result.modifiedCount });
  }),
);
