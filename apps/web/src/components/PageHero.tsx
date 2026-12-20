import Link from 'next/link';
import type { ReactNode } from 'react';
import type { ImageRef } from '@tworoutes/shared';
import { cn } from '@tworoutes/ui';
import { breadcrumbLd } from '@/lib/seo';
import { CmsImage } from './CmsImage';
import { JsonLd } from './JsonLd';

/** Inner-page header: breadcrumb (visible + BreadcrumbList JSON-LD), the page's single <h1>, intro and optional image.
 *  v2: soft white band with teal / amber light, matching the home page. */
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
    <section className="relative overflow-hidden border-b border-line bg-mesh-light text-ink">
      <div className={cn('container relative grid items-center gap-8 py-12 sm:py-20', hasImage && 'md:grid-cols-[1.15fr_1fr] lg:gap-14')}>
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="mb-4 text-sm text-ink-mute">
            <ol className="inline-flex flex-wrap items-center gap-x-1 rounded-full border border-line bg-white/80 px-3">
              {all.map((c, i) => (
                <li key={`${c.path}-${i}`} className="flex min-w-0 items-center gap-1">
                  {i > 0 && <span aria-hidden="true" className="text-ink-mute/50">/</span>}
                  {i < all.length - 1 ? (
                    <Link href={c.path} className="inline-flex min-h-[44px] items-center hover:text-navy">
                      {c.name}
                    </Link>
                  ) : (
                    <span aria-current="page" className="truncate font-medium text-teal">
                      {c.name}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
          <h1 className="h1-fluid text-navy">{title}</h1>
          {intro && <p className="lead-fluid mt-4 max-w-2xl text-ink-soft">{intro}</p>}
          {children}
        </div>
        {hasImage && (
          <div className="relative">
            <CmsImage image={image} sizes="(min-width: 768px) 40vw, 100vw" priority className="relative aspect-[16/10] w-full rounded-3xl shadow-float ring-1 ring-black/5" />
          </div>
        )}
      </div>
      <JsonLd data={breadcrumbLd(all)} />
    </section>
  );
}
