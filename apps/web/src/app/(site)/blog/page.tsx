import type { Metadata } from 'next';
import Link from 'next/link';
import type { Paginated } from '@tworoutes/shared';
import { EmptyState } from '@tworoutes/ui';
import { z } from 'zod';
import { CmsImage } from '@/components/CmsImage';
import { StorefrontPageView } from '@/components/StorefrontPageView';
import { cmsPageMeta } from '@/lib/seo';
import { serverGet } from '@/lib/server-api';
import { loadSystemPage } from '@/lib/system-page';
import { displayDate, firstParam } from '@/lib/validation';

export const revalidate = 300;

type RawSearch = Promise<Record<string, string | string[] | undefined>>;

const text = (max: number) =>
  z
    .string()
    .transform((s) => s.trim().slice(0, max))
    .optional()
    .catch(undefined);
/** Untrusted query string → safe values (bad page numbers fall back to 1, long text is cut). */
const searchSchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
  category: text(60),
  q: text(100),
});

async function readSearch(searchParams: RawSearch) {
  const raw = await searchParams;
  const sp = searchSchema.parse({ page: firstParam(raw.page) ?? 1, category: firstParam(raw.category), q: firstParam(raw.q) });
  return { page: sp.page, category: sp.category || undefined, q: sp.q || undefined };
}

export async function generateMetadata({ searchParams }: { searchParams: RawSearch }): Promise<Metadata> {
  const sp = await readSearch(searchParams);
  const { page, settings } = await loadSystemPage('blog');
  const n = sp.page;
  // Filtered/search result pages are not indexed; paginated pages canonicalise to themselves.
  return cmsPageMeta(page, n > 1 ? `/blog?page=${n}` : '/blog', settings, sp.q || sp.category ? { noIndex: true } : {});
}

interface PostCard {
  _id: string;
  slug: string;
  title: string;
  excerpt?: string;
  coverImage?: string;
  coverAlt?: string;
  category?: string;
  publishedAt?: string;
}

export default async function BlogPage({ searchParams }: { searchParams: RawSearch }) {
  const sp = await readSearch(searchParams);
  const pageNo = sp.page;
  const params = new URLSearchParams({ page: String(pageNo), limit: '12' });
  if (sp.category) params.set('category', sp.category);
  if (sp.q) params.set('q', sp.q);
  const [{ page, settings }, data] = await Promise.all([
    loadSystemPage('blog'),
    serverGet<Paginated<PostCard> & { categories?: string[] }>(`/public/blog?${params.toString()}`, { revalidate: 300, tags: ['blog'] }),
  ]);
  const posts = (data?.items ?? []).filter((p) => p?.slug && p.title);
  const categories = (data?.categories ?? []).filter((c): c is string => typeof c === 'string' && c.length > 0);
  const qs = (n: number) => {
    const p = new URLSearchParams();
    if (n > 1) p.set('page', String(n));
    if (sp.category) p.set('category', sp.category);
    if (sp.q) p.set('q', sp.q);
    const s = p.toString();
    return s ? `/blog?${s}` : '/blog';
  };

  return (
    <StorefrontPageView page={page} path="/blog" settings={settings} childrenFirst>
      <div className="container py-8 sm:py-12">
        <form className="mb-6 flex flex-col gap-3 sm:flex-row" action="/blog" role="search">
          <label className="flex-1">
            <span className="sr-only">Search articles</span>
            <input name="q" defaultValue={sp.q} type="search" placeholder="Search articles" className="h-11 w-full rounded-xl border border-line px-3.5 text-base focus:border-teal focus:outline-none focus:ring-4 focus:ring-teal/15" />
          </label>
          <button type="submit" className="btn btn-primary">
            Search
          </button>
        </form>
        {categories.length > 0 && (
          <nav aria-label="Categories" className="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
            <Link href="/blog" aria-current={!sp.category ? 'page' : undefined} className={`inline-flex min-h-[44px] shrink-0 items-center rounded-full border px-4 text-sm ${!sp.category ? 'border-navy bg-navy text-white' : 'border-line'}`}>
              All
            </Link>
            {categories.map((c) => (
              <Link
                key={c}
                href={`/blog?category=${encodeURIComponent(c)}`}
                aria-current={sp.category === c ? 'page' : undefined}
                className={`inline-flex min-h-[44px] shrink-0 items-center rounded-full border px-4 text-sm ${sp.category === c ? 'border-navy bg-navy text-white' : 'border-line'}`}
              >
                {c}
              </Link>
            ))}
          </nav>
        )}
        {data === null ? (
          <EmptyState title="Articles are temporarily unavailable" text="Please try again in a few minutes." />
        ) : posts.length === 0 ? (
          <EmptyState title={sp.q ? 'No articles match your search' : 'No articles yet'} text="New guides are coming soon." />
        ) : (
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((p) => {
              const published = displayDate(p.publishedAt);
              return (
                <li key={p._id ?? p.slug}>
                  <article className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-white transition hover:shadow-pop">
                    {p.coverImage && <CmsImage image={{ url: p.coverImage, alt: p.coverAlt ?? '' }} alt="" sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" className="aspect-[16/9] w-full" />}
                    <div className="flex flex-1 flex-col p-5">
                      {p.category && <p className="text-sm font-medium text-teal">{p.category}</p>}
                      <h2 className="mt-1 text-lg font-semibold text-navy">
                        <Link href={`/blog/${p.slug}`} className="after:absolute after:inset-0 hover:underline">
                          {p.title}
                        </Link>
                      </h2>
                      {p.excerpt && <p className="mt-2 line-clamp-3 text-ink-soft">{p.excerpt}</p>}
                      {published && (
                        <p className="mt-auto pt-3 text-sm text-ink-mute">
                          <time dateTime={p.publishedAt}>{published}</time>
                        </p>
                      )}
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        )}
        {data && (data.pages ?? 0) > 1 && (
          <nav className="mt-8 flex justify-between" aria-label="Pagination">
            {pageNo > 1 ? (
              <Link href={qs(pageNo - 1)} rel="prev" className="btn btn-outline">
                ← Newer
              </Link>
            ) : (
              <span />
            )}
            {pageNo < data.pages ? (
              <Link href={qs(pageNo + 1)} rel="next" className="btn btn-outline">
                Older →
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </div>
    </StorefrontPageView>
  );
}
