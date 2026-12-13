// Small request helpers shared by the route modules.
import type { Request } from 'express';
import type { ZodTypeAny, z } from 'zod';
import { AppError } from '../lib/http';

/** Files placed on req by a multer `.array()` middleware (empty when none were sent). */
export function uploadedFiles(req: Request): Express.Multer.File[] {
  return Array.isArray(req.files) ? req.files : [];
}

/** Validates data outside the validate() middleware (e.g. multipart fields); 400 with the same message format. */
export function parseOrThrow<S extends ZodTypeAny>(schema: S, data: unknown): z.infer<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const first = result.error.issues[0];
    const message = first ? `${first.path.join('.') || 'input'}: ${first.message}` : 'Invalid input';
    throw AppError.badRequest(message, result.error.flatten().fieldErrors as Record<string, string[]>);
  }
  return result.data as z.infer<S>;
}
