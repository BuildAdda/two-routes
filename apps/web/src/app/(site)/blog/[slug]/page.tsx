import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { CmsImage } from '@/components/CmsImage';
import { JsonLd } from '@/components/JsonLd';
import { PageHero } from '@/components/PageHero';
import { RichHtml } from '@/components/blocks/shared';
import { absoluteUrl, pageMeta } from '@/lib/seo';
import { serverFetch } from '@/lib/server-api';
import { SITE_URL, getSiteSettings } from '@/lib/site';
import { getSitemapData } from '@/lib/storefront';
import { displayDate } from '@/lib/validation';
import { ShareButtons } from './ShareButtons';

export const revalidate = 300;
export const dynamicParams = true;

interface Post {
  _id: string;
  slug: string;
  title: string;
  excerpt?: string;
  body?: string;
  coverImage?: string;
  coverAlt?: string;
  category?: string;
  author?: string;
  publishedAt?: string;
  updatedAt?: string;
  seo?: { title?: string; description?: string; ogImage?: string; noIndex?: boolean };
}
interface PostResponse {
  post: Post;
  related?: Pick<Post, '_id' | 'slug' | 'title' | 'excerpt'>[];
}

/** Same shape as the admin blog slug (lower-case words joined by hyphens); case is left to the API. */
const SLUG_RX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/i;

/**
 * Post or null when it does not exist. An unreachable API throws instead, so the error boundary
 * (and the last good ISR copy) is used rather than caching a 404 for a post that exists.
 */
const getPost = cache(async (slug: string): Promise<PostResponse | null> => {
  if (!SLUG_RX.test(slug) || slug.length > 120) return null;
  const res = await serverFetch<PostResponse>(`/public/blog/${encodeURIComponent(slug)}`, { revalidate: 300, tags: ['blog', `blog:${slug}`] });
  if (res.status === 'error') throw new Error(`Blog post "${slug}" could not be loaded: ${res.message}`);
  return res.status === 'ok' && res.data?.post?.slug && res.data.post.title ? res.data : null;
});

export async function generateStaticParams() {
  const { posts } = await getSitemapData(true);
  return posts
    .filter((p) => typeof p?.slug === 'string' && SLUG_RX.test(p.slug))
    .slice(0, 50)
    .map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const [data, settings] = await Promise.all([getPost(slug), getSiteSettings()]);
  if (!data?.post) return { title: 'Article not found', robots: { index: false } };
  const { post } = data;
  return pageMeta(
    {
      title: post.seo?.title || post.title,
      description: post.seo?.description || post.excerpt,
      path: `/blog/${post.slug}`,
      image: post.seo?.ogImage || post.coverImage,
      noIndex: post.seo?.noIndex,
      type: 'article',
      publishedTime: post.publishedAt,
      modifiedTime: post.updatedAt,
    },
    settings.branding,
  );
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [data, settings] = await Promise.all([getPost(slug), getSiteSettings()]);
  if (!data?.post) notFound();
  const { post } = data;
  const related = (data.related ?? []).filter((r) => r?.slug && r.title);
  const url = `${SITE_URL}/blog/${post.slug}`;
  const company = settings.site.companyName;
  const logo = settings.branding.logo?.url ? absoluteUrl(settings.branding.logo.url) : `${SITE_URL}/favicon.svg`;
  const published = displayDate(post.publishedAt, 'long');

  return (
    <>
      <PageHero title={post.title} crumbs={[{ name: 'Blog', path: '/blog' }, { name: post.title, path: `/blog/${post.slug}` }]}>
        <p className="mt-4 text-sm text-ink-mute">
          {post.category}
          {published && (
            <>
              {post.category ? ' · ' : ''}
              <time dateTime={post.publishedAt}>{published}</time>
            </>
          )}
        </p>
      </PageHero>
      <div className="container grid gap-10 py-10 lg:grid-cols-[minmax(0,1fr)_280px]">
        <article className="min-w-0 max-w-3xl">
          {post.coverImage && <CmsImage image={{ url: post.coverImage, alt: post.coverAlt ?? post.title }} sizes="(min-width: 1024px) 768px, 100vw" priority className="mb-6 aspect-[16/9] w-full rounded-2xl" />}
          <RichHtml html={post.body} />
          <ShareButtons url={url} title={post.title} />
        </article>
        {related.length > 0 && (
          <aside aria-labelledby="related">
            <h2 id="related" className="text-lg font-semibold text-navy">
              Related
            </h2>
            <ul className="mt-3 space-y-4">
              {related.map((r) => (
                <li key={r._id}>
                  <Link href={`/blog/${r.slug}`} className="font-medium text-navy hover:text-teal">
                    {r.title}
                  </Link>
                  {r.excerpt && <p className="mt-1 line-clamp-2 text-ink-mute">{r.excerpt}</p>}
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: post.title,
          description: post.excerpt,
          image: post.coverImage ? [absoluteUrl(post.coverImage)] : undefined,
          datePublished: post.publishedAt,
          dateModified: post.updatedAt ?? post.publishedAt,
          mainEntityOfPage: { '@type': 'WebPage', '@id': url },
          author: post.author ? { '@type': 'Person', name: post.author } : { '@type': 'Organization', name: company, url: SITE_URL },
          publisher: { '@type': 'Organization', name: company, logo: { '@type': 'ImageObject', url: logo } },
        }}
      />
    </>
  );
}
