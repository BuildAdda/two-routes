import Link from 'next/link';
import { POLICY_SLUGS } from '@tworoutes/shared';
import { POLICY_TITLES } from '@/lib/fallback-content';
import { isExternalHref, telHref } from '@/lib/format';
import { joinNames, type SiteSettings } from '@/lib/site';
import { CookieSettingsButton } from './CookieSettingsButton';
import { Logo } from './Logo';

const SOCIAL_LABELS: Record<string, string> = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  x: 'X (Twitter)',
  twitter: 'X (Twitter)',
  youtube: 'YouTube',
  linkedin: 'LinkedIn',
  whatsapp: 'WhatsApp',
};

export function Footer({ settings }: { settings: SiteSettings }) {
  const { site, navigation, branding, lanes } = settings;
  const year = new Date().getFullYear();
  const origins = joinNames((lanes?.origins ?? []).map((o) => o?.name).filter((n): n is string => Boolean(n)));
  const count = lanes?.destinations?.length ?? 0;
  const configured = (settings.policies ?? []).filter((p) => p?.slug && p.title);
  const policies =
    configured.length > 0 ? configured : POLICY_SLUGS.map((slug) => ({ slug, title: POLICY_TITLES[slug] ?? slug }));
  // Admin-edited columns: drop half-filled links and empty columns instead of rendering broken anchors.
  const columns = (navigation?.footerColumns ?? [])
    .map((c) => ({ title: c?.title ?? '', links: (c?.links ?? []).filter((l) => l?.href && l.label) }))
    .filter((c) => c.links.length > 0);
  // Policies already linked from an admin footer column are not repeated in the legal row.
  const linked = new Set(
    columns.flatMap((c) => c.links.map((l) => l.href.replace(/[?#].*$/, '').replace(/\/$/, ''))),
  );
  const legalRow = policies.filter((p) => !linked.has(`/${p.slug}`));
  const social = Object.entries(site?.social ?? {}).filter((entry): entry is [string, string] => isExternalHref(entry[1]));
  // 32px rows keep a comfortable tap target (WCAG 2.5.8 asks for 24px) without a very tall footer.
  const linkCls = 'inline-flex min-h-[32px] items-center hover:text-navy hover:underline';
  // Desktop: brand block + one column per admin footer column, all in one row (no wrapping to a 2nd row).
  const colCount = Math.max(columns.length, 1);

  return (
    <footer
      data-theme-slot="footer"
      className="relative border-t border-line bg-surface pb-[calc(1rem+env(safe-area-inset-bottom))] text-ink-soft"
    >
      <div
        className="container grid grid-cols-2 gap-x-6 gap-y-8 py-12 sm:grid-cols-3 sm:py-16 lg:grid-cols-[minmax(0,1.5fr)_repeat(var(--footer-cols),minmax(0,1fr))] lg:gap-x-8"
        style={{ ['--footer-cols' as string]: colCount }}
      >
        <div className="col-span-2 sm:col-span-3 lg:col-span-1">
          <Logo image={branding?.logo} name={site.companyName || undefined} />
          {navigation?.footerTagline && (
            <p className="mt-3 max-w-sm text-sm leading-6 text-ink-soft">{navigation.footerTagline}</p>
          )}
          {origins && count > 0 && (
            <p className="mt-2 text-sm font-medium text-navy">
              We ship from {origins} to{' '}
              <Link href="/ship-to" className="text-teal underline underline-offset-2">
                {count} {count === 1 ? 'country' : 'countries'}
              </Link>
              .
            </p>
          )}
          <address className="mt-3 text-sm not-italic">
            {site.officeAddress && <p className="whitespace-pre-line">{site.officeAddress}</p>}
            {site.phone && (
              <p>
                <a className={linkCls} href={telHref(site.phone)}>
                  {site.phone}
                </a>
              </p>
            )}
            {site.contactEmail && (
              <p>
                <a className={`${linkCls} break-all`} href={`mailto:${site.contactEmail}`}>
                  {site.contactEmail}
                </a>
              </p>
            )}
          </address>
          {social.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-x-4 text-sm" aria-label="Social media">
              {social.map(([key, url]) => (
                <li key={key}>
                  <a href={url} className={linkCls} target="_blank" rel="noopener noreferrer me">
                    {SOCIAL_LABELS[key.toLowerCase()] ?? key}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
        {columns.map((col, i) => (
          <nav key={`${i}-${col.title}`} aria-label={col.title || 'Footer links'}>
            {col.title && <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-navy">{col.title}</h2>}
            <ul className="mt-2 text-sm">
              {col.links.map((l) => (
                <li key={`${l.href}-${l.label}`}>
                  {l.newTab || isExternalHref(l.href) ? (
                    <a href={l.href} className={linkCls} target="_blank" rel="noopener noreferrer">
                      {l.label}
                    </a>
                  ) : (
                    <Link href={l.href} className={linkCls}>
                      {l.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-line">
        {/* Right padding keeps the last lines clear of the floating chat button. */}
        <div className="container py-4 pr-20 sm:pr-24">
          <nav aria-label="Legal">
            <ul className="flex flex-wrap gap-x-5 text-sm">
              {legalRow.map((p) => (
                <li key={p.slug}>
                  <Link href={`/${p.slug}`} className={linkCls}>
                    {p.title}
                  </Link>
                </li>
              ))}
              <li>
                <CookieSettingsButton className={linkCls} />
              </li>
            </ul>
          </nav>
          <div className="mt-2 flex flex-col gap-1 break-words text-legal text-ink-mute lg:flex-row lg:justify-between lg:gap-6">
            <div className="flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3 lg:shrink-0 lg:flex-nowrap lg:whitespace-nowrap">
              <p>
                © {year} {site.legalName || site.companyName}. All rights reserved.
              </p>
              {/* Developer credit (static by agreement, not managed from the admin panel). */}
              <p className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="hidden h-1 w-1 rounded-full bg-ink-mute/50 sm:inline-block" />
                <span>Designed &amp; developed by</span>
                <a
                  href="https://tech.buildadda.in"
                  target="_blank"
                  rel="noopener"
                  className="group relative inline-flex min-h-[32px] items-center font-semibold tracking-wide"
                >
                  <span className="bg-gradient-to-r from-navy to-teal bg-clip-text text-transparent">BuildAdda</span>
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-1.5 h-px origin-left scale-x-0 bg-gradient-to-r from-navy to-teal transition-transform duration-300 group-hover:scale-x-100"
                  />
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </p>
            </div>
            {navigation?.footerNote && <p>{navigation.footerNote}</p>}
          </div>
        </div>
      </div>
    </footer>
  );
}
