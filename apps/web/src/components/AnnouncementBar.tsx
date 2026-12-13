import Link from 'next/link';
import type { Branding } from '@tworoutes/shared';
import { cn } from '@tworoutes/ui';
import { isExternalHref } from '@/lib/format';

const TONES = {
  navy: 'bg-navy-900 text-white',
  orange: 'bg-orange text-navy-900',
  teal: 'bg-teal-700 text-white',
} as const;

/** Thin bar above the header (Admin → Branding → Announcement). Scrolls away with the page, so it never overlaps the sticky header. */
export function AnnouncementBar({ announcement }: { announcement: Branding['announcement'] }) {
  if (!announcement?.enabled || !announcement.text) return null;
  const text = announcement.text.trim();
  if (!text) return null;
  const tone = TONES[announcement.tone ?? 'navy'] ?? TONES.navy;
  const external = isExternalHref(announcement.href);
  return (
    <div data-announce className={cn('relative z-announce', tone)} role="region" aria-label="Announcement">
      <div className="container flex min-h-[44px] items-center justify-center py-2 text-center text-sm font-medium">
        {announcement.href ? (
          external ? (
            <a
              href={announcement.href}
              className="underline-offset-2 hover:underline"
              target="_blank"
              rel="noopener noreferrer"
            >
              {text} →
            </a>
          ) : (
            <Link href={announcement.href} className="underline-offset-2 hover:underline">
              {text} →
            </Link>
          )
        ) : (
          <p>{text}</p>
        )}
      </div>
    </div>
  );
}
