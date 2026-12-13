import { Router, type Request, type Response } from 'express';
import bcrypt from 'bcryptjs';
import { User, nextSequence } from '@tworoutes/db';
import {
  SUITE_PREFIX,
  changePasswordSchema,
  loginSchema,
  otpRequestSchema,
  otpVerifySchema,
  registerSchema,
  resetPasswordSchema,
  type SessionUser,
} from '@tworoutes/shared';
import type { z } from 'zod';
import { isProd } from '../../config/env';
import { AppError, asyncHandler, ok } from '../../lib/http';
import { logger } from '../../lib/logger';
import { needsReaccept, signupConsents } from '../../lib/consent';
import { claimOtpSend, consumeOtp, issueOtp, normalizeIdentifier, normalizePhone } from '../../lib/otp';
import { getPolicyVersions } from '../../lib/policies';
import { getPolicySummaries } from '../../lib/storefront';
import { sendEmail, sendWhatsapp } from '../../lib/queue';
import { createSession, destroyAllSessions, destroySession } from '../../lib/session';
import { currentUser, optionalAuth, requireAuth } from '../../middleware/auth';
import { authLimiter, otpLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';

export const authRouter = Router();
const BCRYPT_ROUNDS = 12;

export const hashPassword = (password: string): Promise<string> => bcrypt.hash(password, BCRYPT_ROUNDS);

type UserLean = {
  _id: unknown;
  name: string;
  email: string;
  phone: string;
  role: string;
  suiteId?: string | null;
  currency?: string | null;
  emailVerified?: boolean | null;
};

export function toSessionUser(u: UserLean): SessionUser {
  return {
    id: String(u._id),
    name: u.name,
    email: u.email,
    phone: u.phone,
    role: u.role as SessionUser['role'],
    suiteId: u.suiteId ?? undefined,
    currency: (u.currency ?? 'INR') as SessionUser['currency'],
    emailVerified: Boolean(u.emailVerified),
  };
}

async function findByIdentifier(identifier: string, withPassword = false) {
  const { email, phone } = normalizeIdentifier(identifier);
  const query = User.findOne(email ? { email } : { phone });
  return withPassword ? query.select('+passwordHash').lean() : query.lean();
}

async function deliverOtp(user: { email: string; phone: string; name: string }, code: string, purpose: string) {
  const vars = { name: user.name, code, purpose, minutes: 10 };
  await Promise.all([sendEmail({ to: [user.email], template: 'otp', vars }), sendWhatsapp({ to: user.phone, template: 'otp', vars })]);
  if (!isProd) logger.info({ email: user.email, purpose }, `DEV OTP: ${code}`);
}

// ---------- Register ----------
authRouter.post(
  '/register',
  authLimiter,
  validate(registerSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const input = req.body as z.infer<typeof registerSchema>;
    const phone = normalizePhone(input.phone);
    const exists = await User.exists({ $or: [{ email: input.email }, { phone }] });
    if (exists) throw AppError.conflict('An account with this email or phone already exists. Please log in.');

    const seq = await nextSequence('suite', 10000);
    const now = new Date();
    // DPDP: record exactly which Terms / Privacy versions were accepted, when, from where.
    const consents = signupConsents(await getPolicyVersions(), input.marketingOptIn, {
      ip: req.ip,
      userAgent: req.get('user-agent') ?? undefined,
      at: now,
    });
    const user = await User.create({
      name: input.name,
      email: input.email,
      phone,
      passwordHash: await hashPassword(input.password),
      role: 'customer',
      suiteId: `${SUITE_PREFIX}${seq}`,
      consentAt: now,
      consents,
      marketingOptIn: input.marketingOptIn,
      lastLoginAt: now,
    });
    await createSession(res, String(user._id), 'customer');

    const code = await issueOtp('verify', user.email);
    await deliverOtp(user, code, 'verify');
    await sendEmail({ to: [user.email], template: 'welcome', vars: { name: user.name, suiteId: user.suiteId ?? '' } });

    ok(res, { user: toSessionUser(user.toObject()), ...(isProd ? {} : { devCode: code }) }, 201);
  }),
);

// ---------- Login (customer + staff share the handler) ----------
function loginHandler(scope: 'customer' | 'staff') {
  return asyncHandler(async (req: Request, res: Response) => {
    const { identifier, password } = req.body as z.infer<typeof loginSchema>;
    const user = await findByIdentifier(identifier, true);
    const valid = user?.passwordHash ? await bcrypt.compare(password, user.passwordHash) : false;
    if (!user || !valid) throw AppError.unauthorized('Wrong email/phone or password');
    if (user.status !== 'active') throw AppError.forbidden('This account is blocked. Please contact support.');
    const isStaff = user.role !== 'customer';
    if (scope === 'staff' && !isStaff) throw AppError.forbidden('This is not a staff account');
    if (scope === 'customer' && isStaff) throw AppError.forbidden('Staff must log in from the admin panel');

    await createSession(res, String(user._id), user.role as SessionUser['role']);
    await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } });
    ok(res, { user: toSessionUser(user) });
  });
}
authRouter.post('/login', authLimiter, validate(loginSchema), loginHandler('customer'));
authRouter.post('/admin/login', authLimiter, validate(loginSchema), loginHandler('staff'));

authRouter.post(
  '/logout',
  optionalAuth,
  asyncHandler(async (req, res) => {
    await destroySession(res, req.user?.sid);
    ok(res, { loggedOut: true });
  }),
);

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const [user, versions] = await Promise.all([User.findById(currentUser(req).id).lean(), getPolicyVersions()]);
    if (!user) throw AppError.unauthorized();
    // Customers must re-accept when the Terms or Privacy version changes (POST /api/me/consents/reaccept).
    const reaccept = user.role === 'customer' ? needsReaccept(user.consents, versions) : false;
    const reacceptPolicies = reaccept
      ? (await getPolicySummaries()).filter((p) => p.slug === 'terms' || p.slug === 'privacy').map((p) => ({ slug: p.slug, title: p.title, version: p.version ?? versions[p.slug as 'terms' | 'privacy'] }))
      : [];
    ok(res, { user: toSessionUser(user), needsReaccept: reaccept, reacceptPolicies });
  }),
);

// ---------- OTP ----------
authRouter.post(
  '/otp/request',
  otpLimiter,
  validate(otpRequestSchema),
  asyncHandler(async (req, res) => {
    const { identifier, purpose } = req.body as z.infer<typeof otpRequestSchema>;
    const user = await findByIdentifier(identifier);
    let devCode: string | undefined;
    // Same reply whether or not the account exists (no account discovery).
    if (user && user.status === 'active' && (await claimOtpSend(purpose, identifier))) {
      const code = await issueOtp(purpose, identifier);
      await deliverOtp(user, code, purpose);
      devCode = code;
    }
    ok(res, { sent: true, ...(isProd || !devCode ? {} : { devCode }) });
  }),
);

authRouter.post(
  '/otp/verify',
  otpLimiter,
  validate(otpVerifySchema),
  asyncHandler(async (req, res) => {
    const { identifier, purpose, code } = req.body as z.infer<typeof otpVerifySchema>;
    if (purpose === 'reset') throw AppError.badRequest('Use the reset password form');
    const user = await findByIdentifier(identifier);
    if (!user) throw AppError.badRequest('Wrong code. Please check and try again.');
    await consumeOtp(purpose, identifier, code);

    const { email } = normalizeIdentifier(identifier);
    if (purpose === 'verify') {
      await User.updateOne({ _id: user._id }, { $set: email ? { emailVerified: true } : { phoneVerified: true } });
    }
    if (purpose === 'login') {
      if (user.status !== 'active') throw AppError.forbidden('This account is blocked. Please contact support.');
      if (user.role !== 'customer') throw AppError.forbidden('Staff must log in from the admin panel');
      await createSession(res, String(user._id), 'customer');
      await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } });
    }
    const fresh = await User.findById(user._id).lean();
    ok(res, { user: fresh ? toSessionUser(fresh) : null });
  }),
);

// ---------- Passwords ----------
authRouter.post(
  '/password/reset',
  otpLimiter,
  validate(resetPasswordSchema),
  asyncHandler(async (req, res) => {
    const { identifier, code, password } = req.body as z.infer<typeof resetPasswordSchema>;
    const user = await findByIdentifier(identifier);
    if (!user) throw AppError.badRequest('Wrong code. Please check and try again.');
    await consumeOtp('reset', identifier, code);
    if (user.status !== 'active') throw AppError.forbidden('This account is blocked. Please contact support.');
    // The code proved access to this email/phone, so it also counts as verified.
    const { email } = normalizeIdentifier(identifier);
    await User.updateOne(
      { _id: user._id },
      { $set: { passwordHash: await hashPassword(password), ...(email ? { emailVerified: true } : { phoneVerified: true }) } },
    );
    await destroyAllSessions(String(user._id));
    ok(res, { reset: true });
  }),
);

authRouter.post(
  '/password/change',
  requireAuth,
  validate(changePasswordSchema),
  asyncHandler(async (req, res) => {
    const me = currentUser(req);
    const { currentPassword, newPassword } = req.body as z.infer<typeof changePasswordSchema>;
    const user = await User.findById(me.id).select('+passwordHash').lean();
    if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
      throw AppError.badRequest('Current password is wrong');
    }
    await User.updateOne({ _id: me.id }, { $set: { passwordHash: await hashPassword(newPassword) } });
    await destroyAllSessions(me.id);
    await createSession(res, me.id, me.role);
    ok(res, { changed: true });
  }),
);

