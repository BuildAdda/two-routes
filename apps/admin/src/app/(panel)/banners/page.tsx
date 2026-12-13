'use client';

import { BANNER_PLACEMENTS, bannerSchema } from '@tworoutes/shared';
import { PageHeader, StatusBadge, formatDate } from '@tworoutes/ui';
import { CrudManager } from '@/components/CrudManager';
import { Denied } from '@/components/kit';
import { useStaff } from '@/components/AdminShell';
import { previewUrl } from '@/lib/site';

const PLACEMENT_LABEL: Record<string, string> = { home_hero: 'Home slider', home_strip: 'Home strip', dashboard: 'Customer dashboard' };

export default function BannersPage() {
  const { can } = useStaff();
  if (!can('banners')) return <Denied />;
  return (
    <>
      <PageHeader
        title="Banner manager"
        subtitle="Sale and festival banners. Each banner has a desktop picture (1920×640) and a mobile picture (750×900)."
        actions={
          <a href={previewUrl('/')} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center rounded-xl border border-line bg-white px-4 text-[15px] font-semibold text-navy hover:bg-surface">
            Preview on website
          </a>
        }
      />
      <CrudManager
        endpoint="/admin/banners"
        entity="banner"
        schema={bannerSchema}
        defaults={{ active: true, placement: 'home_hero', order: 0, autoScrollSec: 5 }}
        columns={[
          {
            key: 'img',
            label: 'Preview',
            render: (r) => (r.imageDesktop ? <img src={String(r.imageDesktop)} alt={String(r.imageAlt ?? '')} className="h-10 w-24 rounded object-cover" /> : '-'),
          },
          { key: 'title', label: 'Title', render: (r) => <span className="font-medium text-navy">{String(r.title)}</span> },
          { key: 'place', label: 'Place', render: (r) => PLACEMENT_LABEL[String(r.placement)] ?? String(r.placement) },
          { key: 'order', label: 'Order', render: (r) => String(r.order ?? 0) },
          { key: 'dates', label: 'Live', render: (r) => `${r.startAt ? formatDate(String(r.startAt)) : 'now'} → ${r.endAt ? formatDate(String(r.endAt)) : 'no end'}` },
          { key: 'clicks', label: 'Clicks', render: (r) => String(r.clicks ?? 0) },
          { key: 'active', label: 'Status', render: (r) => <StatusBadge status={r.active ? 'active' : 'closed'} /> },
        ]}
        fields={[
          { name: 'title', label: 'Headline', type: 'text', required: true, full: true, hint: 'Big text on the banner, e.g. “Diwali sale – 10% off shipping”.' },
          { name: 'subtitle', label: 'Sub-text (optional)', type: 'text', full: true, hint: 'One short line under the headline.' },
          { name: 'ctaText', label: 'Button text (optional)', type: 'text', hint: 'e.g. “Get a quote”. Empty = no button.' },
          { name: 'ctaUrl', label: 'Button link', type: 'text', hint: 'A page like /rates or a full https:// link.' },
          { name: 'imageDesktop', label: 'Desktop picture', type: 'image', folder: 'banners', required: true, hint: 'Wide picture for computers: 1920×640.', altField: 'imageAlt' },
          { name: 'imageMobile', label: 'Mobile picture', type: 'image', folder: 'banners', required: true, hint: 'Tall picture for phones: 750×900.', altField: 'imageAlt' },
          { name: 'imageAlt', label: 'Picture description (alt text)', type: 'text', full: true, hint: 'What the banner shows, read aloud to blind visitors. Filled in from the picture; change it if needed.' },
          { name: 'placement', label: 'Where it shows', type: 'select', options: BANNER_PLACEMENTS.map((p) => ({ value: p, label: PLACEMENT_LABEL[p] ?? p })), hint: 'Which slider the banner appears in.' },
          { name: 'order', label: 'Order', type: 'number', hint: 'Lower numbers show first.' },
          { name: 'startAt', label: 'Show from (optional)', type: 'datetime', hint: 'Empty = straight away.' },
          { name: 'endAt', label: 'Show until (optional)', type: 'datetime', hint: 'Empty = until you turn it off.' },
          { name: 'autoScrollSec', label: 'Seconds before next banner', type: 'number', hint: '0 = visitors swipe themselves.' },
          { name: 'active', label: 'Published', type: 'checkbox', hint: 'Untick to hide the banner without deleting it.' },
        ]}
      />
    </>
  );
}
