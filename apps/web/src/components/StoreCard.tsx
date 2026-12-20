import Image from 'next/image';
import { isExternalHref } from '@/lib/format';
import { imageSource, isUsableImageUrl } from '@/lib/images';

export interface StoreItem {
  _id: string;
  name: string;
  url: string;
  logo?: string;
  category?: string;
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');

export function StoreCard({ store }: { store: StoreItem }) {
  if (!store?.name) return null;
  const safeUrl = isExternalHref(store.url) ? store.url : undefined;
  const body = (
    <>
      {isUsableImageUrl(store.logo) ? (
        <span className="relative block h-10 w-full">
          <Image {...imageSource(store.logo)} alt="" fill sizes="140px" className="object-contain" />
        </span>
      ) : (
        <span aria-hidden="true" className="grid h-11 w-11 place-items-center rounded-2xl bg-surface text-sm font-semibold text-navy ring-1 ring-line">
          {initials(store.name)}
        </span>
      )}
      <span className="mt-1 font-semibold text-navy">{store.name}</span>
      {store.category && <span className="text-sm text-ink-mute">{store.category}</span>}
      {safeUrl && (
        <span aria-hidden="true" className="absolute right-3 top-3 text-ink-mute opacity-0 transition group-hover:opacity-100">
          ↗
        </span>
      )}
    </>
  );
  const cls =
    'group relative flex h-full min-h-[7.5rem] flex-col items-center justify-center gap-1 rounded-2xl border border-line bg-white p-4 text-center transition duration-300 hover:-translate-y-1 hover:border-teal-100 hover:shadow-soft';
  return safeUrl ? (
    <a href={safeUrl} target="_blank" rel="noopener noreferrer nofollow" className={cls} aria-label={`${store.name} (opens in a new tab)`}>
      {body}
    </a>
  ) : (
    <div className={cls}>{body}</div>
  );
}
