import { objectId } from '@tworoutes/shared';
import type { ZodError, ZodType, ZodTypeDef } from 'zod';

/** Field name → first error message (same shape as `fieldErrors()` from the API client). */
export type FieldErrors = Record<string, string>;

export type ValidationResult<T> = { ok: true; data: T } | { ok: false; errors: FieldErrors };

/**
 * First message per field from a ZodError. Nested paths are joined with dots
 * (`items.0.value`); errors without a path go under `_form`.
 * `messages` replaces zod's generic text with friendlier wording.
 */
export function zodFieldErrors(error: ZodError, messages: Partial<Record<string, string>> = {}): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join('.') : '_form';
    if (!(key in out)) out[key] = messages[key] ?? issue.message;
  }
  return out;
}

/** Client-side form check with a shared zod schema: parsed data, or one message per field. */
export function validateForm<T>(schema: ZodType<T, ZodTypeDef, unknown>, input: unknown, messages: Partial<Record<string, string>> = {}): ValidationResult<T> {
  const result = schema.safeParse(input);
  return result.success ? { ok: true, data: result.data } : { ok: false, errors: zodFieldErrors(result.error, messages) };
}

/** Moves focus to the first invalid control of a form (after React has rendered the errors). */
export function focusFirstInvalid(form: HTMLFormElement | null, fields: string[]): void {
  if (!form) return;
  for (const name of fields) {
    const el = form.elements.namedItem(name);
    if (el instanceof HTMLElement) {
      el.focus();
      return;
    }
  }
}

/** Route params such as [id] are Mongo ObjectIds: check before calling the API. */
export function isObjectId(value: unknown): value is string {
  return typeof value === 'string' && objectId.safeParse(value).success;
}

/** Next.js search params may repeat (`?q=a&q=b`); use the first value only. */
export function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Locale date for display, or null for missing/invalid input (never "Invalid Date"). */
export function displayDate(value: string | undefined, month: 'short' | 'long' = 'short'): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString('en-IN', { day: 'numeric', month, year: 'numeric' });
}
