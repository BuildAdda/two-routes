import Image from 'next/image';
import Link from 'next/link';
import type { ImageRef } from '@tworoutes/shared';
import { imageSource, isUsableImageUrl } from '@/lib/images';

/** Festival theme decoration anchor (Santa hat, diya…): empty unless html[data-theme-logo] is set (see app/themes.css). */
function LogoSlot() {
  return <span className="logo-slot" aria-hidden="true" />;
}

/** Logo from Admin → Branding (image), or the built-in text logo when none is set. */
export function Logo({
  light = false,
  image,
  name = 'TwoRoutes',
  priority = false,
}: {
  light?: boolean;
  image?: ImageRef | null;
  name?: string;
  priority?: boolean;
}) {
  const url = image?.url;
  if (isUsableImageUrl(url)) {
    const h = 36;
    const w = image?.width;
    const hh = image?.height;
    // Bad dimensions from Admin (0, negative, missing) fall back to a typical 4:1 wordmark.
    const raw = w && hh && w > 0 && hh > 0 ? w / hh : 4;
    const ratio = Number.isFinite(raw) ? Math.min(Math.max(raw, 0.5), 8) : 4;
    return (
      <Link href="/" className="inline-flex min-h-[44px] shrink-0 items-center" aria-label={`${name} home`}>
        <span className="relative inline-flex">
          <Image
            {...imageSource(url)}
            alt={image?.alt || name}
            width={Math.round(h * ratio)}
            height={h}
            priority={priority}
            style={{ width: 'auto' }}
            className="h-9 max-w-[180px] object-contain"
          />
          <LogoSlot />
        </span>
      </Link>
    );
  }
  const [first, second] = name === 'TwoRoutes' ? ['Two', 'Routes'] : [name, ''];
  return (
    <Link
      href="/"
      className="inline-flex min-h-[44px] shrink-0 items-center gap-2"
      aria-label={`${name} home`}
    >
      <span className="relative inline-flex shrink-0">
        <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
          <rect width="32" height="32" rx="9" fill={light ? '#ffffff' : '#111827'} />
          <path
            d="M8 21c4-10 12-10 16 0"
            fill="none"
            stroke="#f19d37"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M8 11c4 10 12 10 16 0"
            fill="none"
            stroke="#0f766e"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </svg>
        <LogoSlot />
      </span>
      <span className={`text-lg font-semibold tracking-tight ${light ? 'text-white' : 'text-navy'}`}>
        {first}
        {second && <span className="text-teal">{second}</span>}
      </span>
    </Link>
  );
}
