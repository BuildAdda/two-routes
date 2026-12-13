import { Router } from 'express';
import { ROLE_MODULES, type StaffRole } from '@tworoutes/shared';
import { AppError, ok } from '../../lib/http';
import { currentUser } from '../../middleware/auth';
import { businessRouter } from './business.routes';
import { contentRouter } from './content.routes';
import { engagementRouter } from './engagement.routes';
import { lanesRouter } from './lanes.routes';
import { mediaAdminRouter } from './media.routes';
import { operationsRouter } from './operations.routes';
import { storefrontRouter } from './storefront.routes';

/** Everything under /api/admin. Each route checks its own module permission. */
export const adminRouter = Router();

adminRouter.use((req, _res, next) => {
  if (currentUser(req).role === 'customer') return next(AppError.forbidden('Staff account required'));
  next();
});

/** Which menu items this staff member may see. */
adminRouter.get('/me/modules', (req, res) => {
  const role = currentUser(req).role as StaffRole;
  ok(res, { role, modules: ROLE_MODULES[role] ?? [] });
});

adminRouter.use(businessRouter);
adminRouter.use(operationsRouter);
adminRouter.use(contentRouter);
adminRouter.use(engagementRouter);
adminRouter.use(lanesRouter);
adminRouter.use(storefrontRouter);
adminRouter.use(mediaAdminRouter);
