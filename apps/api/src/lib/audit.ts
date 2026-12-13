import type { Request } from 'express';
import { ActivityLog } from '@tworoutes/db';
import { logger } from './logger';

/** Records an admin action. Never throws: logging must not block the action. */
export async function audit(
  req: Request,
  action: string,
  entity: string,
  entityId?: string,
  meta?: Record<string, unknown>,
): Promise<void> {
  try {
    await ActivityLog.create({
      actor: req.user?.id,
      actorName: req.user?.name,
      action,
      entity,
      entityId,
      meta,
      ip: req.ip,
    });
  } catch (err) {
    logger.error({ err, action, entity }, 'Activity log write failed');
  }
}
