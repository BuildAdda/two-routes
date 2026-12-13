'use client';

import { PageHeader } from '@tworoutes/ui';
import { useStaff } from '@/components/AdminShell';
import { Denied } from '@/components/kit';
import { MediaLibrary } from '@/components/media/MediaLibrary';

export default function MediaPage() {
  const { can } = useStaff();
  if (!can('media')) return <Denied />;
  return (
    <>
      <PageHeader title="Image library" subtitle="Every picture used on the website. Tap a picture to change its description, name or folder, or to delete it." />
      <details className="mb-5 rounded-2xl border border-line bg-white px-4 py-2 shadow-card">
        <summary className="min-h-11 cursor-pointer py-2.5 text-[15px] font-semibold text-navy">How to name pictures</summary>
        <div className="space-y-2 pb-3 text-[15px] text-ink-soft">
          <p>
            Names are filled in for you as <b>folder-section-description</b>, plus <b>-desktop</b> or <b>-mobile</b> when the picture is only for one screen size. Use lower-case words joined by hyphens.
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>home-hero-shop-india-desktop.webp</li>
            <li>banners-home-hero-festive-sale-mobile.webp</li>
            <li>brand-logo-primary.svg</li>
            <li>ship-to-us-cover.webp</li>
          </ul>
          <p>Always write a short description (alt text). It is read aloud to blind visitors and helps Google show your pictures.</p>
        </div>
      </details>
      <MediaLibrary mode="manage" />
    </>
  );
}
