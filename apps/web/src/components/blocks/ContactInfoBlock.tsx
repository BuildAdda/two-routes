import type { BlockOf } from '@tworoutes/shared';
import { telHref } from '@/lib/format';
import { Section, headingId, type BlockProps } from './shared';

/** Only Google Maps embeds are allowed in the map iframe. */
const safeMapUrl = (url?: string) => (url && /^https:\/\/(www\.)?google\.[a-z.]+\/maps\/embed/.test(url) ? url : undefined);

export function ContactDetails({ ctx, showMap = true, showHours = true, headingLevel = 'h2', heading }: Pick<BlockProps<unknown>, 'ctx'> & { showMap?: boolean; showHours?: boolean; headingLevel?: 'h2' | 'h3'; heading?: string }) {
  const { site } = ctx.settings;
  const hours = ctx.settings.branding?.businessHours;
  const wa = (site.whatsapp ?? '').replace(/[^\d]/g, '');
  const map = showMap ? safeMapUrl(site.mapEmbedUrl) : undefined;
  const H = headingLevel;
  const rows: { label: string; value: string; href: string; external?: boolean }[] = [
    ...(site.phone ? [{ label: 'Phone', value: site.phone, href: telHref(site.phone) }] : []),
    ...(wa ? [{ label: 'WhatsApp', value: site.whatsapp, href: `https://wa.me/${wa}`, external: true }] : []),
    ...(site.contactEmail ? [{ label: 'Email', value: site.contactEmail, href: `mailto:${site.contactEmail}` }] : []),
    ...(site.supportEmail && site.supportEmail !== site.contactEmail ? [{ label: 'Support', value: site.supportEmail, href: `mailto:${site.supportEmail}` }] : []),
  ];
  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-surface p-5">
        <H className="text-lg font-semibold text-navy">{heading || 'Reach us'}</H>
        {/* An empty list is hidden rather than rendered as an empty <ul>. */}
        <ul className="mt-3 space-y-1" hidden={rows.length === 0}>
          {rows.map((r) => (
            <li key={r.label} className="flex flex-wrap items-center gap-x-2">
              <span className="text-ink-mute">{r.label}:</span>
              <a className="inline-flex min-h-[44px] items-center break-all font-medium text-teal" href={r.href} {...(r.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                {r.value}
              </a>
            </li>
          ))}
        </ul>
        {showHours && hours && <p className="mt-2 text-ink-soft">Hours: {hours}</p>}
      </div>
      {site.officeAddress && (
        <div className="rounded-2xl bg-surface p-5">
          <H className="text-lg font-semibold text-navy">Office</H>
          <address className="mt-2 whitespace-pre-line not-italic text-ink-soft">{site.officeAddress}</address>
        </div>
      )}
      {map && <iframe title="Office location map" src={map} className="h-64 w-full rounded-2xl border-0" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />}
    </div>
  );
}

export function ContactInfoBlock({ block, ctx }: BlockProps<BlockOf<'contactInfo'>>) {
  const hid = headingId(block.id);
  return (
    <Section id={block.id} anchor={block.anchor} labelledBy={hid} compact>
      <h2 id={hid} className="sr-only">
        {block.heading || 'Contact details'}
      </h2>
      <div className="max-w-xl">
        <ContactDetails ctx={ctx} showMap={block.showMap} showHours={block.showHours} heading={block.heading} headingLevel="h3" />
      </div>
    </Section>
  );
}
