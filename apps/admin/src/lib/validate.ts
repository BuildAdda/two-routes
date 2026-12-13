// Small client-side validation helpers shared by the admin forms.
// Server-side zod schemas from @tworoutes/shared stay the source of truth: forms
// run the same schema before sending so the data-entry person sees field errors
// immediately instead of a generic "invalid request" after a round trip.

import { zodIssuesToErrors } from '@/components/form';

/** Anything with zod's safeParse (keeps this file free of a direct zod import). */
export interface SafeParser {
  safeParse: (value: unknown) => { success: true } | { success: false; error: { issues: { path: (string | number)[]; message: string }[] } };
}

/** Runs a shared zod schema; returns field errors ({ "a.b": "msg" }) or null when valid. */
export function validateWith(schema: SafeParser, value: unknown): Record<string, string> | null {
  const result = schema.safeParse(value);
  if (result.success) return null;
  const errors = zodIssuesToErrors(result.error.issues);
  return Object.keys(errors).length > 0 ? errors : { _form: 'Please check the form' };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const isEmail = (v: string) => EMAIL_RE.test(v.trim());

export function isHttpUrl(v: string): boolean {
  try {
    const u = new URL(v.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

/** A link target: site path (/rates), anchor (#faq), mailto:/tel: or a full http(s) URL. */
export function isLinkTarget(v: string): boolean {
  const s = v.trim();
  if (!s) return false;
  if (s.startsWith('/') && !s.startsWith('//')) return true;
  if (s.startsWith('#') || /^(mailto|tel):/i.test(s)) return true;
  return isHttpUrl(s);
}

/** Splits "a@x.com, b@y.com" (commas, spaces or new lines) into a trimmed list. */
export const splitList = (v: unknown): string[] =>
  String(v ?? '')
    .split(/[,\s]+/)
    .map((e) => e.trim())
    .filter(Boolean);

/** First message of an errors map, for a summary line above the save button. */
export const FIX_FIELDS_MSG = 'Please fix the fields marked in red.';
