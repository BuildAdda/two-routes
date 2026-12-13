import type { BlockOf } from '@tworoutes/shared';
import { ContactForm } from '../ContactForm';
import { Section, headingId, type BlockProps } from './shared';

export function ContactFormBlock({ block }: BlockProps<BlockOf<'contactForm'>>) {
  const hid = headingId(block.id);
  return (
    <Section id={block.id} anchor={block.anchor ?? 'contact-form'} labelledBy={hid} compact>
      <div className="max-w-2xl rounded-2xl border border-line bg-white p-5 sm:p-6">
        <h2 id={hid} className="text-xl font-semibold text-navy">
          {block.heading || 'Send us a message'}
        </h2>
        {block.intro && <p className="mt-1 text-ink-soft">{block.intro}</p>}
        <div className="mt-4">
          <ContactForm />
        </div>
      </div>
    </Section>
  );
}
