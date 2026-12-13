// Friendly names, descriptions, icons and starting content for every section type.

import type { Block, BlockType } from '@tworoutes/shared';
import { shortId } from '@/lib/site';

export interface BlockMeta {
  name: string;
  description: string;
  /** SVG path(s) for a 24×24 stroke icon. */
  icon: string;
}

/** Meta for a block type, with a safe fallback for types saved by a newer/older version. */
export function blockMeta(type: string): BlockMeta {
  return (BLOCK_META as Record<string, BlockMeta | undefined>)[type] ?? { name: type || 'Section', description: '', icon: 'M4 4h16v16H4z' };
}

export const BLOCK_META: Record<BlockType, BlockMeta> = {
  hero: { name: 'Hero banner', description: 'Big heading at the top of the page with text, buttons and a picture.', icon: 'M3 5h18v14H3zM7 10h10M7 14h6' },
  bannerSlider: { name: 'Sale banner slider', description: 'Shows the live banners from the Banner Manager as a slider.', icon: 'M3 6h18v12H3zM8 21h8M10 12l-2-2 2-2M14 8l2 2-2 2' },
  calculator: { name: 'Price calculator', description: 'Lets visitors check the shipping price for their parcel.', icon: 'M6 3h12v18H6zM9 7h6M9 11h1M14 11h1M9 15h1M14 15h1' },
  steps: { name: 'Steps', description: 'Numbered steps, e.g. “How it works” in 3–4 steps.', icon: 'M4 6h2M4 12h2M4 18h2M9 6h11M9 12h11M9 18h11' },
  features: { name: 'Feature list', description: 'Short benefits with a title and one or two lines each.', icon: 'M5 12l3 3 6-6M4 4h16v16H4z' },
  cards: { name: 'Cards', description: 'Boxes with a picture, text, bullet points and a link — good for services.', icon: 'M3 4h8v8H3zM13 4h8v8h-8zM3 14h8v6H3zM13 14h8v6h-8z' },
  stats: { name: 'Numbers', description: 'Big numbers like “50,000+ parcels shipped”.', icon: 'M4 20V10M10 20V4M16 20v-7M22 20H2' },
  testimonials: { name: 'Customer reviews', description: 'Quotes from happy customers with name, place and star rating.', icon: 'M7 8h10M7 12h6M4 4h16v12H8l-4 4z' },
  richText: { name: 'Text', description: 'Free text with headings, lists, links and tables — like a Word page.', icon: 'M4 6h16M4 10h16M4 14h10M4 18h12' },
  imageText: { name: 'Image + text', description: 'A picture on one side and text on the other.', icon: 'M3 5h8v14H3zM14 7h7M14 11h7M14 15h5' },
  cta: { name: 'Call to action', description: 'Coloured strip with a short message and a button (e.g. “Sign up free”).', icon: 'M3 8h18v8H3zM14 12h4M16 10l2 2-2 2' },
  faqList: { name: 'FAQs', description: 'Questions and answers from “Blog, FAQs & Stores”.', icon: 'M9 9a3 3 0 1 1 4 2.8c-.6.3-1 .9-1 1.6V14M12 18h.01M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z' },
  storeGrid: { name: 'Store logos', description: 'Logos of Indian shops customers can buy from.', icon: 'M4 9l1-5h14l1 5M4 9h16v11H4zM9 20v-6h6v6' },
  countryGrid: { name: 'Countries we ship to', description: 'Grid of destination countries linking to their country pages.', icon: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM2 12h20M12 2c3 3 3 17 0 20M12 2c-3 3-3 17 0 20' },
  contactInfo: { name: 'Contact details', description: 'Phone, email, WhatsApp, address, hours and map from “Contact details”.', icon: 'M4 5h16v14H4zM4 7l8 6 8-6' },
  contactForm: { name: 'Contact form', description: 'A form visitors fill in to send you a message.', icon: 'M4 4h16v16H4zM8 9h8M8 13h8M8 17h4' },
  logoStrip: { name: 'Logo strip', description: 'A row of partner or courier logos (e.g. DHL, FedEx).', icon: 'M2 10h5v4H2zM9.5 10h5v4h-5zM17 10h5v4h-5z' },
};

export function BlockIcon({ type, className }: { type: BlockType; className?: string }) {
  return (
    <svg className={className ?? 'h-5 w-5'} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={BLOCK_META[type]?.icon ?? 'M4 4h16v16H4z'} />
    </svg>
  );
}

/** A new section with sensible starting content (the user edits it right away). */
export function newBlock(type: BlockType): Block {
  const base = { id: shortId(), visible: true } as const;
  switch (type) {
    case 'hero':
      return { ...base, type, heading: 'Shop from India, ship to your door', text: 'Write one or two lines about what you offer.', tone: 'light', primaryCta: { label: 'Get a quote', href: '/rates' } };
    case 'bannerSlider':
      return { ...base, type, placement: 'home_hero' };
    case 'calculator':
      return { ...base, type, heading: 'Check your shipping price', compact: false };
    case 'steps':
      return {
        ...base,
        type,
        heading: 'How it works',
        layout: 'grid',
        howToSchema: false,
        items: [
          { title: 'Sign up', text: 'Describe the first step.' },
          { title: 'Shop', text: 'Describe the second step.' },
          { title: 'We ship', text: 'Describe the third step.' },
        ],
      };
    case 'features':
      return { ...base, type, heading: 'Why choose us', tone: 'light', columns: 3, items: [{ title: 'Fast delivery', text: 'Describe this benefit in one line.' }] };
    case 'cards':
      return { ...base, type, heading: 'Our services', tone: 'light', serviceSchema: false, items: [{ title: 'Service name', text: 'Describe this service.', points: [] }] };
    case 'stats':
      return { ...base, type, items: [{ value: '50,000+', label: 'Parcels shipped' }] };
    case 'testimonials':
      return { ...base, type, heading: 'What our customers say', items: [{ quote: 'Write what the customer said here.', name: 'Customer name', rating: 5 }] };
    case 'richText':
      return { ...base, type, html: '' };
    case 'imageText':
      return { ...base, type, heading: 'Section heading', html: '', image: { url: '', alt: '' }, imageSide: 'right' };
    case 'cta':
      return { ...base, type, heading: 'Ready to ship?', tone: 'dark', primaryCta: { label: 'Sign up free', href: '/signup' } };
    case 'faqList':
      return { ...base, type, heading: 'Frequently asked questions', categories: [], limit: 6, searchable: false, faqSchema: true };
    case 'storeGrid':
      return { ...base, type, heading: 'Popular Indian stores', limit: 8, showFilter: false };
    case 'countryGrid':
      return { ...base, type, heading: 'Countries we ship to', countries: [], limit: 12 };
    case 'contactInfo':
      return { ...base, type, showMap: true, showHours: true };
    case 'contactForm':
      return { ...base, type, heading: 'Send us a message' };
    case 'logoStrip':
      return { ...base, type, items: [] };
  }
}

/** One-line summary for the collapsed section card. */
export function blockSummary(b: Block): string {
  const h = 'heading' in b ? b.heading : undefined;
  if (h) return h;
  switch (b.type) {
    case 'bannerSlider':
      return `Banners: ${b.placement === 'home_hero' ? 'Home slider' : b.placement === 'home_strip' ? 'Home strip' : 'Dashboard'}`;
    case 'stats':
      return (b.items ?? []).map((i) => i?.value).filter(Boolean).join(' · ');
    case 'richText':
      return (b.html ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Empty text';
    case 'logoStrip':
      return `${b.items?.length ?? 0} logo${b.items?.length === 1 ? '' : 's'}`;
    default:
      return '';
  }
}
