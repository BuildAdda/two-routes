import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { MulterError } from 'multer';
import { ZodError } from 'zod';
import { isProd } from '../config/env';
import { AppError } from '../lib/http';
import { logger } from '../lib/logger';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(404, 'NOT_FOUND', `Route ${req.method} ${req.path} not found`));
}

/** Errors from body-parser / http-errors carry a 4xx status and `expose: true`. */
function isClientHttpError(err: unknown): err is { status: number; message: string; type?: string } {
  if (typeof err !== 'object' || err === null) return false;
  const { status, expose } = err as { status?: unknown; expose?: unknown };
  return typeof status === 'number' && status >= 400 && status < 500 && expose === true;
}

/** Maps any thrown value to an AppError (expected errors keep their status; the rest are 500s). */
export function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  if (err instanceof ZodError) {
    const details = err.flatten().fieldErrors as Record<string, string[]>;
    const first = err.issues[0];
    return AppError.badRequest(first ? `${first.path.join('.') || 'input'}: ${first.message}` : 'Invalid input', details);
  }
  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.fromEntries(Object.entries(err.errors).map(([k, v]) => [k, [v.message]]));
    return AppError.badRequest('Some fields are invalid', details);
  }
  // Malformed ids reaching a query: the record cannot exist.
  if (err instanceof mongoose.Error.CastError) return AppError.notFound();
  if (typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 11000) {
    const key = Object.keys((err as { keyValue?: object | null }).keyValue ?? {})[0] ?? 'value';
    return AppError.conflict(`This ${key} is already in use`);
  }
  if (err instanceof MulterError) {
    return AppError.badRequest(err.code === 'LIMIT_FILE_SIZE' ? 'File is too large' : err.message);
  }
  if (err instanceof SyntaxError && 'body' in err) return AppError.badRequest('Invalid JSON body');
  if (isClientHttpError(err)) {
    if (err.type === 'entity.too.large') return new AppError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
    return new AppError(err.status, 'BAD_REQUEST', err.message);
  }
  // Unexpected: never leak internals in production.
  const message = isProd ? 'Something went wrong. Please try again.' : err instanceof Error ? err.message : String(err);
  return new AppError(500, 'INTERNAL', message);
}

// Express recognises error middleware by its 4 arguments.
export function errorHandler(err: unknown, req: Request, res: Response, next: NextFunction): void {
  const appErr = toAppError(err);
  if (appErr.status >= 500) logger.error({ err, path: req.path, method: req.method }, 'Unhandled error');

  // Streaming responses (PDFs, media) may already have sent headers: let Express close the socket.
  if (res.headersSent) {
    next(err);
    return;
  }
  res.status(appErr.status).json({
    ok: false,
    error: { code: appErr.code, message: appErr.message, details: appErr.details },
  });
}
