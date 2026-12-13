// Admin → Image Library (Google Drive). List / upload / rename / move / delete / sync.
import { Router } from 'express';
import { MediaAsset } from '@tworoutes/db';
import {
  mediaListQuery,
  mediaUpdateSchema,
  mediaUploadFieldsSchema,
  type MediaFolder,
} from '@tworoutes/shared';
import { z } from 'zod';
import { audit } from '../../lib/audit';
import { AppError, asyncHandler, escapeRegex, ok, paginated, query } from '../../lib/http';
import { logger } from '../../lib/logger';
import {
  deleteAsset,
  findUsage,
  mediaStatus,
  syncFromProvider,
  toMediaDto,
  updateAsset,
  uploadAsset,
} from '../../lib/media';
import { uploadMedia } from '../../lib/media/upload';
import { revalidateLater } from '../../lib/revalidate';
import { currentUser, requireModule } from '../../middleware/auth';
import { validId, validate } from '../../middleware/validate';
import { parseOrThrow, uploadedFiles } from '../helpers';

export const mediaAdminRouter = Router();
mediaAdminRouter.use('/media', requireModule('media'));

/** ?force=1 / ?force=true deletes an image that is still in use; anything else means no. */
const deleteQuery = z.object({ force: z.unknown().transform((v) => v === '1' || v === 'true') });

mediaAdminRouter.get(
  '/media/status',
  asyncHandler(async (_req, res) => ok(res, await mediaStatus())),
);

mediaAdminRouter.get(
  '/media',
  validate(mediaListQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { folder, q, page, limit } = query<z.infer<typeof mediaListQuery>>(req);
    const filter: Record<string, unknown> = {};
    if (folder) filter.folder = folder;
    if (q) {
      const rx = { $regex: escapeRegex(q), $options: 'i' };
      filter.$or = [{ name: rx }, { alt: rx }];
    }
    const [items, total] = await Promise.all([
      MediaAsset.find(filter)
        .sort({ folder: 1, name: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      MediaAsset.countDocuments(filter),
    ]);
    ok(res, paginated(items.map(toMediaDto), total, page, limit));
  }),
);

mediaAdminRouter.post(
  '/media/sync',
  asyncHandler(async (req, res) => {
    const result = await syncFromProvider(currentUser(req).id);
    await audit(req, 'sync', 'media', undefined, { added: result.added, invalid: result.invalid.length });
    if (result.added > 0) revalidateLater(['media']);
    ok(res, result);
  }),
);

mediaAdminRouter.post(
  '/media',
  uploadMedia.array('files', 20),
  asyncHandler(async (req, res) => {
    const files = uploadedFiles(req);
    if (files.length === 0) throw AppError.badRequest('Choose at least one image');
    const { folder, alt, name } = parseOrThrow(mediaUploadFieldsSchema, req.body ?? {});
    if (name && files.length > 1)
      throw AppError.badRequest('A file name can only be given when uploading one image');
    const by = currentUser(req).id;
    const uploaded = [];
    const failed: { file: string; error: string }[] = [];
    // Sequential so derived names (-2, -3 ...) never collide.
    for (const f of files) {
      try {
        // eslint-disable-next-line no-await-in-loop
        uploaded.push(
          await uploadAsset({
            buffer: f.buffer,
            originalName: f.originalname,
            folder: folder as MediaFolder,
            alt,
            name,
            uploadedBy: by,
          }),
        );
      } catch (err) {
        if (!(err instanceof AppError)) logger.error({ err, file: f.originalname }, 'Media upload failed');
        failed.push({
          file: f.originalname,
          error: err instanceof AppError ? err.message : 'Upload failed. Please try again.',
        });
      }
    }
    if (uploaded.length === 0)
      throw AppError.badRequest(failed[0]?.error ?? 'Upload failed', {
        files: failed.map((f) => `${f.file}: ${f.error}`),
      });
    await audit(req, 'upload', 'media', undefined, {
      folder,
      names: uploaded.map((u) => u.name),
      failed: failed.length,
    });
    revalidateLater(['media']);
    ok(res, { items: uploaded, failed }, 201);
  }),
);

mediaAdminRouter.get(
  '/media/:id',
  validId(),
  asyncHandler(async (req, res) => {
    const asset = await MediaAsset.findById(req.params.id).lean();
    if (!asset) throw AppError.notFound('Image');
    ok(res, toMediaDto(asset));
  }),
);

mediaAdminRouter.get(
  '/media/:id/usage',
  validId(),
  asyncHandler(async (req, res) => {
    const asset = await MediaAsset.findById(req.params.id).select('driveFileId').lean();
    if (!asset) throw AppError.notFound('Image');
    ok(res, { usage: await findUsage(asset) });
  }),
);

mediaAdminRouter.put(
  '/media/:id',
  validId(),
  validate(mediaUpdateSchema),
  asyncHandler(async (req, res) => {
    const change = req.body as z.infer<typeof mediaUpdateSchema>;
    const asset = await updateAsset(String(req.params.id), change);
    await audit(req, 'update', 'media', asset.id, change as Record<string, unknown>);
    revalidateLater(['media']);
    ok(res, asset);
  }),
);

mediaAdminRouter.delete(
  '/media/:id',
  validId(),
  validate(deleteQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { force } = query<z.infer<typeof deleteQuery>>(req);
    const result = await deleteAsset(String(req.params.id), force);
    if (!result.deleted) {
      res.status(409).json({
        ok: false,
        error: {
          code: 'IN_USE',
          message: 'This image is used on the website. Replace it there first, or delete anyway.',
          details: { usage: result.usage.map((u) => u.label) },
        },
        usage: result.usage,
      });
      return;
    }
    await audit(req, 'delete', 'media', String(req.params.id), { force });
    revalidateLater(['media', 'pages']);
    ok(res, result);
  }),
);
