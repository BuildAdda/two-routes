// Current Terms / Privacy versions (from the policy pages) — used for consent records.
import { StorefrontPage } from '@tworoutes/db';
import type { PolicyVersions } from './consent';
import { bust, cached } from './redis';

export const POLICY_VERSIONS_CACHE = 'cache:policy-versions';
/** Used when a policy page has no version yet. */
export const DEFAULT_POLICY_VERSION = '1';

export async function getPolicyVersions(): Promise<PolicyVersions> {
  return cached(POLICY_VERSIONS_CACHE, 600, async () => {
    const pages = await StorefrontPage.find({ slug: { $in: ['terms', 'privacy'] } }).select('slug version').lean();
    const version = (slug: string) => pages.find((p) => p.slug === slug)?.version?.trim() || DEFAULT_POLICY_VERSION;
    return { terms: version('terms'), privacy: version('privacy') };
  });
}

export async function clearPolicyVersions(): Promise<void> {
  await bust(POLICY_VERSIONS_CACHE);
}
