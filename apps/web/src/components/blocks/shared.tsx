import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@tworoutes/ui';
import { isExternalHref, isSpecialHref } from '@/lib/format';
import type { SiteSettings } from '@/lib/site';

export interface BlockContext {
  settings: SiteSettings;
  /** Current page path, for logs and structured data URLs. */
  path: string;
  /** Page title (used by fallbacks). */
  pageTitle: string;
  /** Country preselected in calculators (ship-to pages). */
  country?: string;
}

/** Per-block render info computed by BlockRenderer. */
export interface BlockMeta {
  /** This block owns the page's single <h1> (pages without a PageHero). */
  isH1: boolean;
  /** Emit FAQPage JSON-LD (only the first eligible faqList on a page). */
  emitFaqSchema: boolean;
  /** Type of the previous visible block (lets a compact calculator overlap a hero). */
  prevType?: string;
  index: number;
}

export interface BlockProps<B> {
  block: B;
  ctx: BlockContext;
  meta: BlockMeta;
}

export type Tone = 'light' | 'surface' | 'dark' | 'orange';

const TONES: Record<Tone, string> = {
  light: 'bg-white text-ink',
  surface: 'bg-surface text-ink',
  // v2 white theme (client choice): a CMS 'dark' section renders as a soft, light feature band.
  dark: 'bg-mesh-light text-ink relative overflow-hidden',
  orange: 'bg-orange-50 text-ink',
};

export function headingId(blockId: string) {
  return `h-${(blockId ?? '').replace(/[^a-zA-Z0-9_-]/g, '') || 'block'}`;
}

export function Section({
  id,
  anchor,
  tone = 'light',
  labelledBy,
  label,
  className,
  children,
  compact = false,
}: {
  id: string;
  anchor?: string;
  tone?: Tone;
  labelledBy?: string;
  label?: string;
  className?: string;
  children: ReactNode;
  compact?: boolean;
}) {
  return (
    <section
      id={anchor}
      data-block={id}
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : label}
      className={cn(TONES[tone], compact ? 'py-8 sm:py-10' : 'section', anchor && 'scroll-mt-24', className)}
    >
      <div className="container relative">{children}</div>
    </section>
  );
}

export function SectionHeading({
  id,
  eyebrow,
  heading,
  intro,
  as = 'h2',
  dark = false,
  center = false,
  action,
}: {
  id: string;
  eyebrow?: string;
  heading?: string;
  intro?: string;
  as?: 'h1' | 'h2';
  dark?: boolean;
  center?: boolean;
  action?: ReactNode;
}) {
  if (!heading && !eyebrow && !intro) return null;
  const H = as;
  return (
    <div data-reveal className={cn('flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between', center && 'items-center text-center sm:flex-col sm:items-center')}>
      <div className={cn('max-w-2xl', center && 'mx-auto')}>
        {eyebrow && <p className={cn('eyebrow', dark && 'text-orange')}>{eyebrow}</p>}
        {heading && (
          <H id={id} className={cn(as === 'h1' ? 'h1-fluid' : 'h2-fluid', eyebrow && 'mt-3', dark ? 'text-white' : 'text-navy')}>
            {heading}
          </H>
        )}
        {intro && <p className={cn('lead-fluid mt-3', dark ? 'text-navy-100' : 'text-ink-soft')}>{intro}</p>}
      </div>
      {action}
    </div>
  );
}

/** CTA link: internal paths use next/link, external open safely in a new tab. */
export function CtaLink({ cta, variant = 'accent', className }: { cta?: { label: string; href: string } | null; variant?: 'accent' | 'primary' | 'outline' | 'outline-light' | 'text'; className?: string }) {
  if (!cta?.label || !cta.href) return null;
  const cls =
    variant === 'text'
      ? cn('inline-flex min-h-[44px] items-center gap-1 font-semibold text-teal hover:underline', className)
      : cn('btn', `btn-${variant}`, className);
  if (isExternalHref(cta.href)) {
    return (
      <a href={cta.href} className={cls} target="_blank" rel="noopener noreferrer">
        {cta.label}
      </a>
    );
  }
  if (isSpecialHref(cta.href)) {
    return (
      <a href={cta.href} className={cls}>
        {cta.label}
      </a>
    );
  }
  return (
    <Link href={cta.href} className={cls}>
      {cta.label}
    </Link>
  );
}

/** Rich HTML from the CMS. The API sanitises it (allow-list) before saving. */
export function RichHtml({ html, className, dark = false }: { html?: string | null; className?: string; dark?: boolean }) {
  if (!html?.trim()) return null;
  return <div className={cn('prose-tr', dark && 'prose-invert-tr', className)} dangerouslySetInnerHTML={{ __html: html }} />;
}

export const lower = (code: string | null | undefined) => (code ?? '').toLowerCase();
