import type { BlockOf } from '@tworoutes/shared';
import { getFaqs } from '@/lib/content';
import { FaqAccordion, FaqSearch } from '../FaqSearch';
import { JsonLd } from '../JsonLd';
import { Section, SectionHeading, headingId, type BlockProps } from './shared';

export async function FaqListBlock({ block, meta }: BlockProps<BlockOf<'faqList'>>) {
  const all = await getFaqs();
  const cats = (block.categories ?? []).map((c) => c.toLowerCase());
  const filtered = cats.length > 0 ? all.filter((f) => cats.includes((f.category ?? '').toLowerCase())) : all;
  const faqs = block.searchable ? filtered : filtered.slice(0, block.limit);
  if (faqs.length === 0) return null;
  const hid = headingId(block.id);
  return (
    <Section id={block.id} anchor={block.anchor} labelledBy={hid}>
      {block.searchable ? (
        <div className="mx-auto max-w-3xl">
          <SectionHeading id={hid} heading={block.heading} as={meta.isH1 ? 'h1' : 'h2'} />
          <div className="mt-6">
            <FaqSearch faqs={faqs} headingLevel="h3" />
          </div>
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.75fr)] lg:gap-16">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SectionHeading id={hid} heading={block.heading} as={meta.isH1 ? 'h1' : 'h2'} />
          </div>
          <FaqAccordion items={faqs} />
        </div>
      )}
      {block.faqSchema && meta.emitFaqSchema && (
        <JsonLd
          data={{
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.question, acceptedAnswer: { '@type': 'Answer', text: f.answer } })),
          }}
        />
      )}
    </Section>
  );
}
