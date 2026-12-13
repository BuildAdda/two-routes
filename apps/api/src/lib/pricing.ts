import { getSetting, RateCard } from '@tworoutes/db';
import {
  CONTACT_FOR_QUOTE_MESSAGE,
  FX_REDIS_KEY,
  SAMPLE_RATE_CARD,
  calculateQuote,
  type FxInfo,
  type Quote,
  type QuoteInput,
  type RateCardConfig,
} from '@tworoutes/shared';
import { getLaneZones, requireLane } from './lanes';
import { bust, cached, redis } from './redis';
import { logger } from './logger';

const RATE_CACHE = 'cache:ratecard:active';
export const FX_KEY = FX_REDIS_KEY;

/** The one active rate card (v2.2: no per-route cards; zones come from lanes). */
export async function getActiveRateCard(): Promise<RateCardConfig> {
  return cached(RATE_CACHE, 300, async () => {
    const doc = await RateCard.findOne({ active: true }).sort({ updatedAt: -1 }).lean();
    const config = (doc?.config as Partial<RateCardConfig> | undefined) ?? SAMPLE_RATE_CARD;
    // Old cards may miss newer fields: start from the sample shape so nothing is undefined.
    return { ...SAMPLE_RATE_CARD, priceRules: [], ...config, countryZones: undefined } as RateCardConfig;
  });
}

export async function clearRateCache(): Promise<void> {
  await bust(RATE_CACHE, 'cache:public:settings');
}

export interface LaneQuote extends Quote {
  origin: string;
  destination: string;
  message?: string;
}

/**
 * Validates the lane (400 for inactive / non-destination / same country), then prices with
 * lane zones. Destinations without a zone return quotable=false + a "contact us" message.
 */
export async function quote(input: QuoteInput): Promise<LaneQuote> {
  const lane = await requireLane(input.country, input.origin);
  const [card, zones] = await Promise.all([getActiveRateCard(), getLaneZones()]);
  const result = calculateQuote({ ...input, country: lane.destination, origin: lane.origin }, card, zones);
  return {
    ...result,
    origin: lane.origin,
    destination: lane.destination,
    quotable: lane.quotable,
    ...(lane.quotable ? {} : { message: CONTACT_FOR_QUOTE_MESSAGE }),
  };
}

/**
 * Live USD→INR rate. Worker refreshes Redis every 15 minutes; admin can override
 * with a manual rate. Falls back to the last saved rate if Redis is empty.
 */
export async function getFx(): Promise<FxInfo> {
  const [settings, card] = await Promise.all([getSetting('fx'), getActiveRateCard()]);
  const markupPct = settings.markupPct || card.fxMarkupPct || 0;
  if (settings.manualRate > 0) {
    return { inrPerUsd: settings.manualRate, source: 'manual', updatedAt: new Date().toISOString(), markupPct };
  }
  try {
    const raw = await redis.get(FX_KEY);
    if (raw) {
      const live = JSON.parse(raw) as Partial<{ inrPerUsd: unknown; source: unknown; updatedAt: unknown }> | null;
      if (typeof live?.inrPerUsd === 'number' && live.inrPerUsd > 0) {
        return {
          inrPerUsd: live.inrPerUsd,
          source: typeof live.source === 'string' ? live.source : 'live',
          updatedAt: typeof live.updatedAt === 'string' ? live.updatedAt : new Date(0).toISOString(),
          markupPct,
        };
      }
      logger.warn('Cached FX rate has an unexpected shape; using the last saved rate');
    }
  } catch (err) {
    logger.warn({ err }, 'FX read from Redis failed');
  }
  return {
    inrPerUsd: settings.lastRate,
    source: settings.lastSource,
    updatedAt: settings.lastUpdatedAt || new Date(0).toISOString(),
    markupPct,
  };
}
