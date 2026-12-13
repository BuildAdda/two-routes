// Legal consent records (DPDP Act 2023). Pure helpers: no DB access, easy to test.
import type { ConsentPurpose, ConsentRecord } from '@tworoutes/shared';

export interface PolicyVersions {
  terms: string;
  privacy: string;
}

/** Stored form (Date instead of ISO string). */
export type StoredConsent = Omit<ConsentRecord, 'at'> & { at: Date };

export interface ConsentContext {
  ip?: string;
  userAgent?: string;
  source: ConsentRecord['source'];
  at?: Date;
}

const clip = (v: string | undefined, max: number) => (v ? v.slice(0, max) : undefined);

function record(purpose: ConsentPurpose, granted: boolean, version: string, ctx: ConsentContext): StoredConsent {
  return {
    purpose,
    granted,
    version,
    at: ctx.at ?? new Date(),
    ip: clip(ctx.ip, 64),
    userAgent: clip(ctx.userAgent, 300),
    source: ctx.source,
  };
}

/** Terms + Privacy acceptance with the current policy versions. */
export function legalConsents(versions: PolicyVersions, ctx: ConsentContext): StoredConsent[] {
  return [record('terms', true, versions.terms, ctx), record('privacy', true, versions.privacy, ctx)];
}

/** Marketing choices; the version is the privacy version they were given under. */
export function marketingConsents(
  choice: { marketing_email?: boolean; marketing_whatsapp?: boolean },
  privacyVersion: string,
  ctx: ConsentContext,
): StoredConsent[] {
  const out: StoredConsent[] = [];
  if (choice.marketing_email !== undefined) out.push(record('marketing_email', choice.marketing_email, privacyVersion, ctx));
  if (choice.marketing_whatsapp !== undefined) out.push(record('marketing_whatsapp', choice.marketing_whatsapp, privacyVersion, ctx));
  return out;
}

/** Everything recorded at signup: terms, privacy and both marketing purposes. */
export function signupConsents(versions: PolicyVersions, marketingOptIn: boolean, ctx: Omit<ConsentContext, 'source'>): StoredConsent[] {
  const full = { ...ctx, source: 'signup' as const, at: ctx.at ?? new Date() };
  return [
    ...legalConsents(versions, full),
    ...marketingConsents({ marketing_email: marketingOptIn, marketing_whatsapp: marketingOptIn }, versions.privacy, full),
  ];
}

type ConsentLike = { purpose?: string | null; granted?: boolean | null; version?: string | null; at?: Date | string | null };

/** Latest row per purpose (records are append-only, so the newest wins). */
export function latestConsent(consents: ConsentLike[] | null | undefined, purpose: ConsentPurpose): ConsentLike | undefined {
  let latest: ConsentLike | undefined;
  for (const c of consents ?? []) {
    if (c.purpose !== purpose) continue;
    if (!latest || new Date(c.at ?? 0).getTime() >= new Date(latest.at ?? 0).getTime()) latest = c;
  }
  return latest;
}

/** True when the customer has not accepted the current Terms or Privacy version. */
export function needsReaccept(consents: ConsentLike[] | null | undefined, versions: PolicyVersions): boolean {
  const terms = latestConsent(consents, 'terms');
  const privacy = latestConsent(consents, 'privacy');
  return !(terms?.granted && terms.version === versions.terms && privacy?.granted && privacy.version === versions.privacy);
}

/** Current marketing choice from the log. */
export function marketingState(consents: ConsentLike[] | null | undefined) {
  return {
    marketing_email: Boolean(latestConsent(consents, 'marketing_email')?.granted),
    marketing_whatsapp: Boolean(latestConsent(consents, 'marketing_whatsapp')?.granted),
  };
}
