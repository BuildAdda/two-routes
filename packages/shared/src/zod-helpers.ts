// Internal zod building blocks shared by schemas.ts and storefront.ts (not re-exported).
import { z } from 'zod';

/** Required text: trimmed, with a length range. */
export const trimmed = (min = 1, max = 200) => z.string().trim().min(min).max(max);

/** Optional text: trimmed; an empty string becomes `undefined`. */
export const optionalText = (max = 2000) => z.string().trim().max(max).optional().or(z.literal('').transform(() => undefined));

/** ISO 3166-1 alpha-2 country code, normalised to upper case. */
export const countryCode = z.string().trim().length(2).toUpperCase();

/** Optional country code; an empty string becomes `undefined`. */
export const optionalCountryCode = countryCode.optional().or(z.literal('').transform(() => undefined));

/** kebab-case slug ("how-it-works"). */
export const SLUG_RX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
