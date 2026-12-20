import type { BlockOf } from '@tworoutes/shared';
import { serverGet } from '@/lib/server-api';
import { BannerSlider, type BannerItem } from '../BannerSlider';
import { HeroBlock } from './HeroBlock';
import type { BlockProps } from './shared';

export async function BannerSliderBlock({ block, ctx, meta }: BlockProps<BlockOf<'bannerSlider'>>) {
  const raw = await serverGet<BannerItem[]>(`/public/banners?placement=${encodeURIComponent(block.placement ?? '')}`, { revalidate: 300, tags: ['banners', 'media'] });
  const banners = (Array.isArray(raw) ? raw : []).filter((b) => b?.id && b.title && b.imageDesktop);
  if (banners.length > 0) {
    // Highlight chips: the country count comes from live lanes; the other two repeat promises already made in the
    // home page content (features block). Move them into the CMS before go-live if they should be editable.
    const countries = ctx.settings.lanes?.destinations?.length ?? 0;
    const trust = [countries > 0 ? `Ships to ${countries} countries` : '', 'Free Indian address', 'Pay in ₹ or $'].filter(Boolean);
    return (
      <div id={block.anchor} data-block={block.id}>
        <BannerSlider banners={banners} firstIsH1={meta.isH1} secondary={{ label: 'Check rates', href: '/rates' }} trust={trust} />
      </div>
    );
  }
  // No live banner (or API down): a plain hero so the page still has its headline.
  return (
    <HeroBlock
      ctx={ctx}
      meta={meta}
      block={{
        id: block.id,
        type: 'hero',
        visible: true,
        anchor: block.anchor,
        heading: block.fallbackHeading || ctx.pageTitle,
        text: block.fallbackText,
        tone: 'dark',
        primaryCta: { label: ctx.settings.navigation?.headerCta?.loggedOutLabel || 'Sign up free', href: '/signup' },
        secondaryCta: { label: 'Check rates', href: '/rates' },
      }}
    />
  );
}
