// Public image stream: GET /api/media/:id (Drive file id or local:<file>).
// Long immutable caching: an id never changes content (a replaced image gets a new id).
import { Router } from 'express';
import { asyncHandler, AppError } from '../../lib/http';
import { MEDIA_ID_RX, readMedia } from '../../lib/media';

export const mediaPublicRouter = Router();

mediaPublicRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id ?? '');
    if (!MEDIA_ID_RX.test(id)) throw AppError.notFound('Image');
    const media = await readMedia(id);
    if (!media) throw AppError.notFound('Image');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('ETag', media.etag);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (media.mimeType === 'image/svg+xml') {
      // SVG opened directly must not run scripts on the API origin.
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src data:");
    }
    if (req.headers['if-none-match'] === media.etag) {
      res.status(304).end();
      return;
    }
    res.type(media.mimeType);
    res.setHeader('Content-Length', String(media.data.length));
    res.end(media.data);
  }),
);
