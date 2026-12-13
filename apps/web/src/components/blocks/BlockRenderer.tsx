import { Suspense, type ReactNode } from 'react';
import { blockSchema, type Block } from '@tworoutes/shared';
import { BannerSliderBlock } from './BannerSliderBlock';
import { BlockErrorBoundary } from './BlockErrorBoundary';
import { CalculatorBlock } from './CalculatorBlock';
import { CardsBlock } from './CardsBlock';
import { ContactFormBlock } from './ContactFormBlock';
import { ContactInfoBlock } from './ContactInfoBlock';
import { CountryGridBlock } from './CountryGridBlock';
import { CtaBlock } from './CtaBlock';
import { FaqListBlock } from './FaqListBlock';
import { FeaturesBlock } from './FeaturesBlock';
import { HeroBlock } from './HeroBlock';
import { ImageTextBlock } from './ImageTextBlock';
import { LogoStripBlock } from './LogoStripBlock';
import { RichTextBlock } from './RichTextBlock';
import { StatsBlock } from './StatsBlock';
import { StepsBlock } from './StepsBlock';
import { StoreGridBlock } from './StoreGridBlock';
import { TestimonialsBlock } from './TestimonialsBlock';
import type { BlockContext, BlockMeta } from './shared';

/** Validates raw CMS blocks; invalid ones are skipped with a log so the page still renders. */
export function parseBlocks(raw: unknown[] | null | undefined, path: string): Block[] {
  const out: Block[] = [];
  (Array.isArray(raw) ? raw : []).forEach((item, i) => {
    const result = blockSchema.safeParse(item);
    if (!result.success) {
      const type = (item as { type?: unknown } | null)?.type;
      console.error(`[blocks] ${path}: block #${i} (${String(type)}) is invalid and was skipped`, result.error.issues.slice(0, 5));
      return;
    }
    if (result.data.visible === false) return;
    out.push(result.data);
  });
  return out;
}

function renderBlock(block: Block, ctx: BlockContext, meta: BlockMeta): ReactNode {
  switch (block.type) {
    case 'hero':
      return <HeroBlock block={block} ctx={ctx} meta={meta} />;
    case 'bannerSlider':
      return <BannerSliderBlock block={block} ctx={ctx} meta={meta} />;
    case 'calculator':
      return <CalculatorBlock block={block} ctx={ctx} meta={meta} />;
    case 'steps':
      return <StepsBlock block={block} ctx={ctx} meta={meta} />;
    case 'features':
      return <FeaturesBlock block={block} ctx={ctx} meta={meta} />;
    case 'cards':
      return <CardsBlock block={block} ctx={ctx} meta={meta} />;
    case 'stats':
      return <StatsBlock block={block} ctx={ctx} meta={meta} />;
    case 'testimonials':
      return <TestimonialsBlock block={block} ctx={ctx} meta={meta} />;
    case 'richText':
      return <RichTextBlock block={block} ctx={ctx} meta={meta} />;
    case 'imageText':
      return <ImageTextBlock block={block} ctx={ctx} meta={meta} />;
    case 'cta':
      return <CtaBlock block={block} ctx={ctx} meta={meta} />;
    case 'faqList':
      return <FaqListBlock block={block} ctx={ctx} meta={meta} />;
    case 'storeGrid':
      return <StoreGridBlock block={block} ctx={ctx} meta={meta} />;
    case 'countryGrid':
      return <CountryGridBlock block={block} ctx={ctx} meta={meta} />;
    case 'contactInfo':
      return <ContactInfoBlock block={block} ctx={ctx} meta={meta} />;
    case 'contactForm':
      return <ContactFormBlock block={block} ctx={ctx} meta={meta} />;
    case 'logoStrip':
      return <LogoStripBlock block={block} ctx={ctx} meta={meta} />;
    default: {
      const unknownType: never = block;
      console.error(`[blocks] ${ctx.path}: no renderer for block`, unknownType);
      return null;
    }
  }
}

const H1_CAPABLE = new Set<Block['type']>(['hero', 'bannerSlider', 'steps', 'features', 'cards', 'richText', 'imageText', 'cta', 'faqList', 'storeGrid', 'countryGrid']);

function BlockSkeleton() {
  return (
    <div className="container py-10" aria-hidden="true">
      <div className="skeleton h-8 w-2/3 max-w-md" />
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="skeleton h-28" />
        <div className="skeleton h-28" />
        <div className="skeleton hidden h-28 sm:block" />
        <div className="skeleton hidden h-28 lg:block" />
      </div>
    </div>
  );
}

/**
 * Renders a page's blocks in order. Each block is validated, may be hidden, and is
 * isolated by an error boundary + Suspense so a slow or broken block never breaks the page.
 * `ownsH1`: the page has no PageHero, so the first heading-capable block renders the <h1>.
 */
export function BlockRenderer({ blocks, ctx, ownsH1 = false }: { blocks: unknown[] | null | undefined; ctx: BlockContext; ownsH1?: boolean }) {
  const parsed = parseBlocks(blocks, ctx.path);
  const h1Index = ownsH1 ? parsed.findIndex((b) => H1_CAPABLE.has(b.type) && ('heading' in b ? Boolean(b.heading) : true)) : -1;
  const faqIndex = parsed.findIndex((b) => b.type === 'faqList' && b.faqSchema);
  return (
    <>
      {ownsH1 && h1Index === -1 && <h1 className="sr-only">{ctx.pageTitle}</h1>}
      {parsed.map((block, index) => {
        const meta: BlockMeta = { isH1: index === h1Index, emitFaqSchema: index === faqIndex, prevType: parsed[index - 1]?.type, index };
        return (
          <BlockErrorBoundary key={`${block.id}-${index}`} blockId={block.id} blockType={block.type}>
            <Suspense fallback={<BlockSkeleton />}>{renderBlock(block, ctx, meta)}</Suspense>
          </BlockErrorBoundary>
        );
      })}
    </>
  );
}

export type { BlockContext } from './shared';
