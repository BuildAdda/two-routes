import Link from 'next/link';
import { BlockRenderer } from './blocks/BlockRenderer';
import { RichHtml } from './blocks/shared';
import { PageHero } from './PageHero';
import type { PageData } from '@/lib/storefront';
import { formatLongDate } from '@/lib/format';
import type { SiteSettings } from '@/lib/site';

type RichBlock = { type: 'richText'; id?: string; heading?: string; html?: string; visible?: boolean };
const isRich = (b: unknown): b is RichBlock => typeof b === 'object' && b !== null && (b as { type?: unknown }).type === 'richText';

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/&[a-z]+;/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'section';

/** Gives every <h2> an id (keeps an existing one) and returns the list for "On this page". HTML is already sanitised by the API. */
function withHeadingIds(html: string, used: Set<string>): { html: string; toc: { id: string; text: string }[] } {
  const toc: { id: string; text: string }[] = [];
  const out = html.replace(/<h2(\s[^>]*)?>([\s\S]*?)<\/h2>/gi, (whole, attrs: string | undefined, inner: string) => {
    const text = inner.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').trim();
    if (!text) return whole;
    const existing = attrs?.match(/\sid="([^"]+)"/)?.[1];
    let id = existing ?? slug(text);
    if (!existing) {
      let n = 2;
      while (used.has(id)) id = `${slug(text)}-${n++}`;
    }
    used.add(id);
    toc.push({ id, text });
    return existing ? whole : `<h2 id="${id}"${attrs ?? ''}>${inner}</h2>`;
  });
  return { html: out, toc };
}

/** Legal page (privacy, terms, …) from the CMS, with version and effective / updated dates.
 *  Text-only policies get a two-column desktop layout: the document (comfortable reading width) and a sticky
 *  "On this page" list on the right, so wide screens are not half empty. Other block mixes use the block renderer. */
export function PolicyView({ page, path, settings }: { page: PageData; path: string; settings: SiteSettings }) {
  const effective = formatLongDate(page.effectiveDate);
  const updated = formatLongDate(page.updatedAt);
  const blocks = Array.isArray(page.blocks) ? page.blocks : [];
  const textOnly = blocks.length > 0 && blocks.every(isRich);
  const used = new Set<string>();
  const docs = textOnly
    ? // Hidden blocks (Admin "visible: off") stay hidden here too, as they do in BlockRenderer.
      blocks.filter((b): b is RichBlock => isRich(b) && b.visible !== false).map((b, i) => {
        // Raw CMS data (this path skips the block schema): only trust string fields.
        const done = withHeadingIds(typeof b.html === 'string' ? b.html : '', used);
        return { key: typeof b.id === 'string' && b.id ? b.id : String(i), heading: typeof b.heading === 'string' ? b.heading : undefined, ...done };
      })
    : [];
  const toc = docs.flatMap((d) => d.toc);
  return (
    <>
      <PageHero title={page.title} intro={page.intro} crumbs={[{ name: page.title, path }]}>
        {(page.version || effective || updated) && (
          <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm text-ink-soft">
            {page.version && (
              <div className="flex gap-1">
                <dt className="text-ink-mute">Version</dt>
                <dd className="font-medium">{page.version}</dd>
              </div>
            )}
            {effective && (
              <div className="flex gap-1">
                <dt className="text-ink-mute">Effective from</dt>
                <dd className="font-medium">
                  <time dateTime={page.effectiveDate}>{effective}</time>
                </dd>
              </div>
            )}
            {updated && (
              <div className="flex gap-1">
                <dt className="text-ink-mute">Last updated</dt>
                <dd className="font-medium">
                  <time dateTime={page.updatedAt}>{updated}</time>
                </dd>
              </div>
            )}
          </dl>
        )}
      </PageHero>
      {textOnly ? (
        <div className="container grid gap-10 py-10 sm:py-12 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-16">
          <article className="min-w-0 max-w-3xl">
            {docs.map((d) => (
              <section key={d.key} className="mb-10 last:mb-0">
                {d.heading && <h2 className="h2-fluid mb-4 text-navy">{d.heading}</h2>}
                <RichHtml html={d.html} />
              </section>
            ))}
          </article>
          <aside className="hidden lg:block" aria-label="On this page">
            <div className="sticky top-[calc(var(--header-h)+1.5rem)] space-y-6">
              {toc.length > 1 && (
                <nav aria-label="On this page" className="border-l border-line pl-5">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-ink-mute">On this page</p>
                  <ol className="mt-3 space-y-1 text-sm">
                    {toc.map((t) => (
                      <li key={t.id}>
                        <a href={`#${t.id}`} className="block py-1 leading-snug text-ink-soft hover:text-navy hover:underline">
                          {t.text}
                        </a>
                      </li>
                    ))}
                  </ol>
                </nav>
              )}
              <div className="rounded-xl border border-line bg-surface p-5 text-sm">
                <p className="font-semibold text-navy">Questions about this policy?</p>
                <p className="mt-1 text-ink-soft">Our team replies within one working day.</p>
                <Link href="/contact" className="mt-3 inline-block font-medium text-teal underline underline-offset-2">
                  Contact us
                </Link>
              </div>
            </div>
          </aside>
        </div>
      ) : (
        <div className="pb-8">
          <BlockRenderer blocks={blocks} ctx={{ settings, path, pageTitle: page.title }} />
        </div>
      )}
    </>
  );
}
