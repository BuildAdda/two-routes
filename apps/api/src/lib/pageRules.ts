// Rules that protect built-in website pages. Pure: used by admin routes and tests.
import { POLICY_SLUGS, RESERVED_SLUGS, SYSTEM_PAGE_SLUGS, blockSchema, type Block, type PageKind } from '@tworoutes/shared';

/** Policies that can never be deleted (signup consent links to them). */
export const LOCKED_POLICY_SLUGS = ['privacy', 'terms'] as const;

const isSystemSlug = (slug: string) => (SYSTEM_PAGE_SLUGS as readonly string[]).includes(slug);
const isPolicySlug = (slug: string) => (POLICY_SLUGS as readonly string[]).includes(slug);
const isReserved = (slug: string) => (RESERVED_SLUGS as readonly string[]).includes(slug);
const isLockedPolicy = (slug: string) => (LOCKED_POLICY_SLUGS as readonly string[]).includes(slug);

interface PageRef {
  slug: string;
  kind: PageKind | string;
}

/** Returns an error message, or null if the new page is allowed. */
export function checkCreatePage(next: PageRef): string | null {
  if (next.kind === 'system') {
    return isSystemSlug(next.slug) ? null : 'Built-in pages are created by the system. Choose "Custom page" instead.';
  }
  if (next.kind === 'policy') {
    if (isPolicySlug(next.slug)) return null;
    return isReserved(next.slug) ? `The address "/${next.slug}" is already used by the website. Choose another one.` : null;
  }
  if (isReserved(next.slug)) return `The address "/${next.slug}" is already used by the website. Choose another one.`;
  return null;
}

export function checkUpdatePage(existing: PageRef, next: PageRef): string | null {
  const protectedPage = existing.kind === 'system' || isLockedPolicy(existing.slug);
  if (protectedPage) {
    if (next.slug !== existing.slug) return 'The address of this built-in page cannot be changed.';
    if (next.kind !== existing.kind) return 'The type of this built-in page cannot be changed.';
    return null;
  }
  if (next.slug !== existing.slug || next.kind !== existing.kind) return checkCreatePage(next);
  return null;
}

export function checkDeletePage(existing: PageRef): string | null {
  if (existing.kind === 'system') return 'Built-in pages cannot be deleted. You can hide sections or unpublish blocks instead.';
  if (isLockedPolicy(existing.slug)) return 'The Privacy Policy and Terms & Conditions cannot be deleted (signup links to them).';
  return null;
}

/** On read: drop blocks that no longer validate (one bad block must not break the page). */
export function validBlocks(blocks: unknown[] | null | undefined, onInvalid?: (index: number, type: unknown, error: string) => void): Block[] {
  const out: Block[] = [];
  (blocks ?? []).forEach((raw, index) => {
    const parsed = blockSchema.safeParse(raw);
    if (parsed.success) out.push(parsed.data);
    else onInvalid?.(index, (raw as { type?: unknown } | null)?.type, parsed.error.issues[0]?.message ?? 'invalid');
  });
  return out;
}
