import 'server-only';
import { cache } from 'react';
import type { FaqItem } from '@/components/FaqSearch';
import type { StoreItem } from '@/components/StoreCard';
import { serverGet } from './server-api';

const list = <T,>(value: T[] | null): T[] => (Array.isArray(value) ? value : []);

/** Published FAQs (all categories). Deduped per request; busted by tag "faqs". */
export const getFaqs = cache(async (): Promise<FaqItem[]> =>
  list(await serverGet<FaqItem[]>('/public/faqs', { revalidate: 600, tags: ['faqs'] })).filter((f) => f?._id && f.question && f.answer),
);

/** Active stores. Busted by tag "stores". */
export const getStores = cache(async (): Promise<StoreItem[]> =>
  list(await serverGet<StoreItem[]>('/public/stores', { revalidate: 600, tags: ['stores', 'media'] })).filter((s) => s?._id && s.name),
);
