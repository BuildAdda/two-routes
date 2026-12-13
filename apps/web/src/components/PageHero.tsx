import Link from 'next/link';
import type { ReactNode } from 'react';
import type { ImageRef } from '@tworoutes/shared';
import { cn } from '@tworoutes/ui';
import { breadcrumbLd } from '@/lib/seo';
import { CmsImage } from './CmsImage';
import { JsonLd } from './JsonLd';

/** Inner-page header: breadcrumb (visible + BreadcrumbList JSON-LD), the page's single <h1>, intro and optional image. */
export function PageHero({
  title,
  intro,
  crumbs,
  image,
  children,
}: {
  title: string;
  intro?: string;
  crumbs: { name: string; path: string }[];
  image?: ImageRef | null;
  children?: ReactNode;
}) {
  const all = [{ name: 'Home', path: '/' }, ...(crumbs ?? []).filter((c) => c?.name && c.path)];
  const hasImage = Boolean(image?.url);
  return (
    <section className="border-b border-line bg-surface">
      <div className={cn('container grid items-center gap-6 py-8 sm:py-12', hasImage && 'md:grid-cols-[1.2fr_1fr]')}>
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="mb-3 text-sm text-ink-mute">
            <ol className="flex flex-wrap items-center gap-x-1">
              {all.map((c, i) => (
                <li key={`${c.path}-${i}`} className="flex min-w-0 items-center gap-1">
                  {i > 0 && <span aria-hidden="true">/</span>}
                  {i < all.length - 1 ? (
                    <Link href={c.path} className="inline-flex min-h-[44px] items-center hover:text-navy hover:underline">
                      {c.name}
                    </Link>
                  ) : (
                    <span aria-current="page" className="truncate text-ink-soft">
                      {c.name}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
          <h1 className="h1-fluid text-navy">{title}</h1>
          {intro && <p className="lead-fluid mt-3 max-w-2xl text-ink-soft">{intro}</p>}
          {children}
        </div>
        {hasImage && <CmsImage image={image} sizes="(min-width: 768px) 40vw, 100vw" priority className="aspect-[16/10] w-full rounded-2xl" />}
      </div>
      <JsonLd data={breadcrumbLd(all)} />
    </section>
  );
}
