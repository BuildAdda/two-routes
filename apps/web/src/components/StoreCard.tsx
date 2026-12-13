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

export function StoreCard({ store }: { store: StoreItem }) {
  if (!store?.name) return null;
  const safeUrl = isExternalHref(store.url) ? store.url : undefined;
  const body = (
    <>
      {isUsableImageUrl(store.logo) ? (
        <span className="relative block h-10 w-full">
          <Image {...imageSource(store.logo)} alt="" fill sizes="140px" className="object-contain" />
        </span>
      ) : null}
      <span className="font-semibold text-navy">{store.name}</span>
      {store.category && <span className="text-sm text-ink-mute">{store.category}</span>}
    </>
  );
  const cls = 'flex h-full min-h-[5.5rem] flex-col items-center justify-center gap-1 rounded-xl border border-line bg-white p-4 text-center transition hover:border-teal';
  return safeUrl ? (
    <a href={safeUrl} target="_blank" rel="noopener noreferrer nofollow" className={cls} aria-label={`${store.name} (opens in a new tab)`}>
      {body}
    </a>
  ) : (
    <div className={cls}>{body}</div>
  );
}
