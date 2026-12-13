import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny } from 'zod';
import { AppError } from '../lib/http';
import { objectId } from '@tworoutes/shared';

/** Validates and replaces req.body / sets req.validatedQuery. */
export function validate(schema: ZodTypeAny, source: 'body' | 'query' = 'body') {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(source === 'body' ? req.body : req.query);
    if (!result.success) {
      const details = result.error.flatten().fieldErrors as Record<string, string[]>;
      const first = result.error.issues[0];
      const message = first ? `${first.path.join('.') || 'input'}: ${first.message}` : 'Invalid input';
      return next(AppError.badRequest(message, details));
    }
    if (source === 'body') req.body = result.data;
    else (req as Request & { validatedQuery: unknown }).validatedQuery = result.data;
    next();
  };
}

/** Rejects malformed :id params before they reach Mongo. */
export function validId(...params: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const names = params.length > 0 ? params : ['id'];
    const bad = names.find((p) => !objectId.safeParse(req.params[p]).success);
    if (bad) return next(AppError.notFound());
    next();
  };
}
