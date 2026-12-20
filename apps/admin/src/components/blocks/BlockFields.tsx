'use client';

// One simple form per section type. Field paths match the zod schema so
// validation errors appear next to the right box.

import type { Block, BlockOf, BlockType, ImageRef } from '@tworoutes/shared';
import { CtaField, LinkField } from '../LinkField';
import { ImagePicker } from '../media/ImagePicker';
import { RichTextEditor } from '../RichTextEditor';
import { MultiSelect, NumberField, RepeatableList, SelectField, TagInput, TextField, Toggle } from '../form';
import { useDestinationOptions } from '@/lib/options';

type Setter<T extends BlockType> = (patch: Partial<BlockOf<T>>) => void;
interface P<T extends BlockType> {
  b: BlockOf<T>;
  set: Setter<T>;
}

function Eyebrow({ value, onChange }: { value?: string; onChange: (v: string) => void }) {
  return <TextField label="Small label above the heading (optional)" help="One or two words in colour, e.g. “HOW IT WORKS”." value={value} onChange={onChange} path="eyebrow" max={60} />;
}
function Heading({ value, onChange, optional = false }: { value?: string; onChange: (v: string) => void; optional?: boolean }) {
  return <TextField label={optional ? 'Heading (optional)' : 'Heading'} help="The big title of this section. Keep it short." value={value} onChange={onChange} path="heading" max={120} counter required={!optional} />;
}
function Intro({ value, onChange, max = 400 }: { value?: string; onChange: (v: string) => void; max?: number }) {
  return <TextField label="Intro text (optional)" help="One or two sentences under the heading." value={value} onChange={onChange} path="intro" max={max} counter multiline rows={2} />;
}

const TONE_HELP = 'The background colour of this section.';

/** Icon names the website understands (apps/web/src/components/blocks/icons.tsx). */
const FEATURE_ICONS: [string, string][] = [
  ['', 'Tick (default)'],
  ['truck', 'Delivery truck'],
  ['plane', 'Aeroplane'],
  ['box', 'Parcel box'],
  ['globe', 'Globe'],
  ['wallet', 'Wallet'],
  ['money', 'Money'],
  ['shield', 'Shield (safe)'],
  ['lock', 'Lock (secure)'],
  ['clock', 'Clock (fast)'],
  ['support', 'Chat / support'],
  ['storage', 'Storage shelf'],
  ['camera', 'Camera (photos)'],
  ['tag', 'Price tag'],
  ['gift', 'Gift'],
  ['star', 'Star'],
  ['heart', 'Heart'],
  ['cart', 'Shopping cart'],
  ['user', 'Person'],
  ['address', 'Map pin (address)'],
];
function iconOptions(current?: string) {
  const opts = FEATURE_ICONS.map(([value, label]) => ({ value, label }));
  if (current && !FEATURE_ICONS.some(([v]) => v === current)) opts.push({ value: current, label: current });
  return opts;
}

function HeroFields({ b, set }: P<'hero'>) {
  return (
    <>
      <Eyebrow value={b.eyebrow} onChange={(eyebrow) => set({ eyebrow })} />
      <Heading value={b.heading} onChange={(heading) => set({ heading })} />
      <TextField label="Text under the heading (optional)" help="One or two sentences that explain the offer." value={b.text} onChange={(text) => set({ text })} path="text" max={400} counter multiline rows={3} />
      <CtaField label="Main button" value={b.primaryCta} onChange={(primaryCta) => set({ primaryCta })} path="primaryCta" />
      <CtaField label="Second button" help="A lighter second button, e.g. “How it works”." value={b.secondaryCta} onChange={(secondaryCta) => set({ secondaryCta })} path="secondaryCta" />
      <ImagePicker label="Picture (desktop)" help="Wide picture shown on computers. Best size 1200×800." value={b.image} onChange={(image) => set({ image })} path="image" folder="home" />
      <ImagePicker label="Picture (mobile, optional)" help="Taller picture for phones. If empty, the desktop picture is used." value={b.imageMobile} onChange={(imageMobile) => set({ imageMobile })} path="imageMobile" folder="home" />
      <SelectField label="Background" help={TONE_HELP} value={b.tone} onChange={(v) => set({ tone: v as 'dark' | 'light' })} options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light grey' }]} />
    </>
  );
}

function BannerSliderFields({ b, set }: P<'bannerSlider'>) {
  return (
    <>
      <SelectField
        label="Which banners"
        help="Banners are added in “Banner Manager”. Only banners for this place are shown."
        value={b.placement}
        onChange={(v) => set({ placement: v as BlockOf<'bannerSlider'>['placement'] })}
        options={[
          { value: 'home_hero', label: 'Home slider' },
          { value: 'home_strip', label: 'Home strip' },
          { value: 'dashboard', label: 'Customer dashboard' },
        ]}
      />
      <TextField label="Heading if no banner is live (optional)" help="Shown only when there is no live banner." value={b.fallbackHeading} onChange={(fallbackHeading) => set({ fallbackHeading })} path="fallbackHeading" max={120} />
      <TextField label="Text if no banner is live (optional)" help="Shown under the heading above." value={b.fallbackText} onChange={(fallbackText) => set({ fallbackText })} path="fallbackText" max={300} multiline rows={2} />
    </>
  );
}

function CalculatorFields({ b, set }: P<'calculator'>) {
  return (
    <>
      <Heading value={b.heading} onChange={(heading) => set({ heading })} optional />
      <Toggle label="Compact size" help="A smaller calculator, good next to other content." checked={b.compact} onChange={(compact) => set({ compact })} />
    </>
  );
}

function StepsFields({ b, set }: P<'steps'>) {
  return (
    <>
      <Eyebrow value={b.eyebrow} onChange={(eyebrow) => set({ eyebrow })} />
      <Heading value={b.heading} onChange={(heading) => set({ heading })} />
      <Intro value={b.intro} onChange={(intro) => set({ intro })} />
      <SelectField label="Layout" help="Boxes side by side, a vertical timeline, or the animated scroll journey (best on the home page, 4 steps)." value={b.layout} onChange={(v) => set({ layout: v as 'grid' | 'timeline' | 'journey' })} options={[{ value: 'grid', label: 'Boxes side by side' }, { value: 'timeline', label: 'Timeline (top to bottom)' }, { value: 'journey', label: 'Scroll journey (animated)' }]} />
      <RepeatableList
        label="Steps"
        help="Between 1 and 10 steps. They are numbered automatically."
        path="items"
        items={b.items ?? []}
        min={1}
        max={10}
        addLabel="Add step"
        itemTitle={(it, i) => `Step ${i + 1}: ${it?.title ?? ''}`}
        newItem={(): (typeof b.items)[number] => ({ title: 'New step', text: 'Describe this step.' })}
        onChange={(items) => set({ items })}
        renderItem={(it, update) => (
          <>
            <TextField label="Step title" help="Short, e.g. “Shop online”." value={it.title} onChange={(title) => update({ ...it, title })} path="title" max={80} required />
            <TextField label="Step text" help="One or two sentences." value={it.text} onChange={(text) => update({ ...it, text })} path="text" max={400} multiline rows={2} required />
            <ImagePicker label="Picture (optional)" value={it.image} onChange={(image) => update({ ...it, image })} path="image" folder="how-it-works" />
          </>
        )}
      />
      <CtaField label="Button under the steps" value={b.cta} onChange={(cta) => set({ cta })} path="cta" />
      <Toggle label="Tell Google these are “how-to” steps" help="Helps Google show your steps in search results. Turn on for the main “How it works” section only." checked={b.howToSchema} onChange={(howToSchema) => set({ howToSchema })} />
    </>
  );
}

function FeaturesFields({ b, set }: P<'features'>) {
  return (
    <>
      <Eyebrow value={b.eyebrow} onChange={(eyebrow) => set({ eyebrow })} />
      <Heading value={b.heading} onChange={(heading) => set({ heading })} />
      <Intro value={b.intro} onChange={(intro) => set({ intro })} />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Background" help={TONE_HELP} value={b.tone} onChange={(v) => set({ tone: v as BlockOf<'features'>['tone'] })} options={[{ value: 'light', label: 'White' }, { value: 'surface', label: 'Light grey' }, { value: 'dark', label: 'Dark' }]} />
        <SelectField label="Items per row (on computers)" help="Phones always show one per row." value={String(b.columns ?? 3)} onChange={(v) => set({ columns: Number(v) })} options={[{ value: '2', label: '2' }, { value: '3', label: '3' }, { value: '4', label: '4' }]} />
      </div>
      <RepeatableList
        label="Features"
        help="Up to 12 short benefits."
        path="items"
        items={b.items ?? []}
        min={1}
        max={12}
        addLabel="Add feature"
        itemTitle={(it) => it?.title ?? ''}
        newItem={(): (typeof b.items)[number] => ({ title: 'New feature', text: 'Describe this benefit.' })}
        onChange={(items) => set({ items })}
        renderItem={(it, update) => (
          <>
            <TextField label="Title" value={it.title} onChange={(title) => update({ ...it, title })} path="title" max={80} required help="A few words." />
            <TextField label="Text" value={it.text} onChange={(text) => update({ ...it, text })} path="text" max={300} multiline rows={2} required help="One or two lines." />
            <SelectField label="Small picture (icon)" help="A small symbol shown next to the title." value={it.icon ?? ''} onChange={(icon) => update({ ...it, icon: icon || undefined })} path="icon" options={iconOptions(it.icon)} />
          </>
        )}
      />
      <CtaField label="Button under the list" value={b.cta} onChange={(cta) => set({ cta })} path="cta" />
    </>
  );
}

function CardsFields({ b, set }: P<'cards'>) {
  return (
    <>
      <Eyebrow value={b.eyebrow} onChange={(eyebrow) => set({ eyebrow })} />
      <Heading value={b.heading} onChange={(heading) => set({ heading })} />
      <Intro value={b.intro} onChange={(intro) => set({ intro })} />
      <SelectField label="Background" help={TONE_HELP} value={b.tone} onChange={(v) => set({ tone: v as 'light' | 'surface' })} options={[{ value: 'light', label: 'White' }, { value: 'surface', label: 'Light grey' }]} />
      <RepeatableList
        label="Cards"
        help="Up to 12 cards."
        path="items"
        items={b.items ?? []}
        min={1}
        max={12}
        addLabel="Add card"
        itemTitle={(it) => it?.title ?? ''}
        newItem={() => ({ title: 'New card', text: 'Describe this card.', points: [] })}
        onChange={(items) => set({ items })}
        renderItem={(it, update) => (
          <>
            <TextField label="Title" help="A few words." value={it.title} onChange={(title) => update({ ...it, title })} path="title" max={80} required />
            <TextField label="Text" help="A short paragraph." value={it.text} onChange={(text) => update({ ...it, text })} path="text" max={600} multiline rows={3} required />
            <TagInput label="Bullet points (optional)" help="Type a point and press Enter. Up to 8." value={it.points ?? []} onChange={(points) => update({ ...it, points })} path="points" max={8} />
            <ImagePicker label="Picture (optional)" value={it.image} onChange={(image) => update({ ...it, image })} path="image" folder="services" />
            <CtaField label="Link button" value={it.link} onChange={(link) => update({ ...it, link })} path="link" />
          </>
        )}
      />
      <Toggle label="Tell Google these are services" help="Turn on for the Services page so Google understands each card is a service you offer." checked={b.serviceSchema} onChange={(serviceSchema) => set({ serviceSchema })} />
    </>
  );
}

function StatsFields({ b, set }: P<'stats'>) {
  return (
    <>
      <Heading value={b.heading} onChange={(heading) => set({ heading })} optional />
      <RepeatableList
        label="Numbers"
        help="Up to 6, e.g. “50,000+” and “Parcels shipped”."
        path="items"
        items={b.items ?? []}
        min={1}
        max={6}
        addLabel="Add number"
        itemTitle={(it) => `${it?.value ?? ''} ${it?.label ?? ''}`}
        newItem={() => ({ value: '100+', label: 'Countries' })}
        onChange={(items) => set({ items })}
        renderItem={(it, update) => (
          <div className="grid gap-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
            <TextField label="Number" help="e.g. 50,000+" value={it.value} onChange={(value) => update({ ...it, value })} path="value" max={20} required />
            <TextField label="What it counts" help="e.g. Parcels shipped" value={it.label} onChange={(label) => update({ ...it, label })} path="label" max={80} required />
          </div>
        )}
      />
    </>
  );
}

function TestimonialsFields({ b, set }: P<'testimonials'>) {
  return (
    <>
      <Heading value={b.heading} onChange={(heading) => set({ heading })} />
      <RepeatableList
        label="Reviews"
        help="Real reviews from customers. Up to 12."
        path="items"
        items={b.items ?? []}
        min={1}
        max={12}
        addLabel="Add review"
        itemTitle={(it) => it?.name ?? ''}
        newItem={() => ({ quote: 'Write what the customer said here.', name: 'Customer name', rating: 5 })}
        onChange={(items) => set({ items })}
        renderItem={(it, update) => (
          <>
            <TextField label="What they said" help="At least 10 characters." value={it.quote} onChange={(quote) => update({ ...it, quote })} path="quote" max={500} counter multiline rows={3} required />
            <div className="grid gap-3 sm:grid-cols-3">
              <TextField label="Name" value={it.name} onChange={(name) => update({ ...it, name })} path="name" max={60} required help="e.g. Priya S." />
              <TextField label="Place (optional)" value={it.place} onChange={(place) => update({ ...it, place })} path="place" max={60} help="e.g. London, UK" />
              <SelectField
                label="Stars"
                help="Leave empty to hide stars."
                value={it.rating ? String(it.rating) : ''}
                onChange={(v) => update({ ...it, rating: v ? Number(v) : undefined })}
                placeholder="No stars"
                options={[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: '★'.repeat(n) }))}
              />
            </div>
            <ImagePicker label="Photo (optional)" value={it.image} onChange={(image) => update({ ...it, image })} path="image" folder="home" />
          </>
        )}
      />
    </>
  );
}

function RichTextFields({ b, set }: P<'richText'>) {
  return (
    <>
      <Heading value={b.heading} onChange={(heading) => set({ heading })} optional />
      <RichTextEditor label="Text" help="Use the toolbar for headings, bold, lists, links and tables." value={b.html} onChange={(html) => set({ html })} path="html" />
    </>
  );
}

function ImageTextFields({ b, set }: P<'imageText'>) {
  return (
    <>
      <Eyebrow value={b.eyebrow} onChange={(eyebrow) => set({ eyebrow })} />
      <Heading value={b.heading} onChange={(heading) => set({ heading })} />
      <RichTextEditor label="Text" help="A few short paragraphs or a list." value={b.html} onChange={(html) => set({ html })} path="html" allowTable={false} minHeight={180} />
      <ImagePicker label="Picture" required value={b.image?.url ? b.image : undefined} onChange={(image) => set({ image: (image ?? { url: '', alt: '' }) as ImageRef })} path="image" folder="about" />
      <SelectField label="Picture side (on computers)" help="On phones the picture is always on top." value={b.imageSide} onChange={(v) => set({ imageSide: v as 'left' | 'right' })} options={[{ value: 'right', label: 'Right' }, { value: 'left', label: 'Left' }]} />
      <CtaField label="Button" value={b.cta} onChange={(cta) => set({ cta })} path="cta" />
    </>
  );
}

function CtaBlockFields({ b, set }: P<'cta'>) {
  return (
    <>
      <Heading value={b.heading} onChange={(heading) => set({ heading })} />
      <TextField label="Text (optional)" help="One short sentence." value={b.text} onChange={(text) => set({ text })} path="text" max={300} multiline rows={2} />
      <CtaField label="Main button" optional={false} value={b.primaryCta} onChange={(primaryCta) => primaryCta && set({ primaryCta })} path="primaryCta" />
      <CtaField label="Second button" value={b.secondaryCta} onChange={(secondaryCta) => set({ secondaryCta })} path="secondaryCta" />
      <SelectField label="Colour" help={TONE_HELP} value={b.tone} onChange={(v) => set({ tone: v as BlockOf<'cta'>['tone'] })} options={[{ value: 'dark', label: 'Dark' }, { value: 'orange', label: 'Warm (amber)' }, { value: 'light', label: 'Light grey' }]} />
    </>
  );
}

function FaqFields({ b, set }: P<'faqList'>) {
  return (
    <>
      <Heading value={b.heading} onChange={(heading) => set({ heading })} />
      <TagInput label="Only these topics (optional)" help="FAQ topics from “Blog, FAQs & Stores”. Leave empty to show all FAQs." value={b.categories} onChange={(categories) => set({ categories })} path="categories" max={10} />
      <NumberField label="How many questions" help="Between 1 and 50." value={b.limit} onChange={(v) => set({ limit: v ?? 6 })} path="limit" min={1} max={50} step={1} />
      <Toggle label="Show a search box" help="Good on the main FAQ page." checked={b.searchable} onChange={(searchable) => set({ searchable })} />
      <Toggle label="Tell Google these are FAQs" help="Lets Google show your questions in search results. Use on one page per topic only." checked={b.faqSchema} onChange={(faqSchema) => set({ faqSchema })} />
    </>
  );
}

function StoreGridFields({ b, set }: P<'storeGrid'>) {
  return (
    <>
      <Eyebrow value={b.eyebrow} onChange={(eyebrow) => set({ eyebrow })} />
      <Heading value={b.heading} onChange={(heading) => set({ heading })} />
      <NumberField label="How many stores" help="Stores are added in “Blog, FAQs & Stores”. Between 1 and 200." value={b.limit} onChange={(v) => set({ limit: v ?? 8 })} path="limit" min={1} max={200} step={1} />
      <Toggle label="Show category filter" help="Buttons like “Fashion”, “Electronics” above the logos." checked={b.showFilter} onChange={(showFilter) => set({ showFilter })} />
      <CtaField label="Button under the logos" value={b.cta} onChange={(cta) => set({ cta })} path="cta" />
    </>
  );
}

function CountryGridFields({ b, set }: P<'countryGrid'>) {
  const options = useDestinationOptions();
  return (
    <>
      <Eyebrow value={b.eyebrow} onChange={(eyebrow) => set({ eyebrow })} />
      <Heading value={b.heading} onChange={(heading) => set({ heading })} />
      <Intro value={b.intro} onChange={(intro) => set({ intro })} />
      <MultiSelect label="Countries to show (optional)" help="Leave empty to show all countries you ship to (set in “Shipping Countries”)." value={b.countries} onChange={(countries) => set({ countries })} options={options} path="countries" />
      <NumberField label="How many countries" help="Between 1 and 250." value={b.limit} onChange={(v) => set({ limit: v ?? 12 })} path="limit" min={1} max={250} step={1} />
      <CtaField label="Button under the grid" value={b.cta} onChange={(cta) => set({ cta })} path="cta" />
    </>
  );
}

function ContactInfoFields({ b, set }: P<'contactInfo'>) {
  return (
    <>
      <Heading value={b.heading} onChange={(heading) => set({ heading })} optional />
      <p className="text-sm text-ink-mute">Phone, email and address come from “Menus, Branding & SEO → Contact details”.</p>
      <Toggle label="Show map" help="Uses the Google Maps link from Contact details." checked={b.showMap} onChange={(showMap) => set({ showMap })} />
      <Toggle label="Show business hours" help="Set in “Menus, Branding & SEO → Branding”." checked={b.showHours} onChange={(showHours) => set({ showHours })} />
    </>
  );
}

function ContactFormFields({ b, set }: P<'contactForm'>) {
  return (
    <>
      <Heading value={b.heading} onChange={(heading) => set({ heading })} optional />
      <Intro value={b.intro} onChange={(intro) => set({ intro })} max={300} />
      <p className="text-sm text-ink-mute">Messages arrive in “Leads & Enquiries” and by email.</p>
    </>
  );
}

function LogoStripFields({ b, set }: P<'logoStrip'>) {
  return (
    <>
      <Heading value={b.heading} onChange={(heading) => set({ heading })} optional />
      <RepeatableList
        label="Logos"
        help="Between 1 and 20 logos. Use SVG or PNG with a clear background."
        path="items"
        items={b.items ?? []}
        min={0}
        max={20}
        addLabel="Add logo"
        itemTitle={(it, i) => it.image?.alt || `Logo ${i + 1}`}
        newItem={(): (typeof b.items)[number] => ({ image: { url: '', alt: '' } })}
        onChange={(items) => set({ items })}
        renderItem={(it, update) => (
          <>
            <ImagePicker label="Logo" required value={it.image?.url ? it.image : undefined} onChange={(image) => update({ ...it, image: image ?? { url: '', alt: '' } })} path="image" folder="brand" />
            <LinkField label="Link (optional)" value={it.href} onChange={(href) => update({ ...it, href: href || undefined })} path="href" />
          </>
        )}
      />
    </>
  );
}

/** Renders the right form for a section. */
export function BlockFields({ block, onChange }: { block: Block; onChange: (b: Block) => void }) {
  const set = (patch: Partial<Block>) => onChange({ ...block, ...patch } as Block);
  switch (block.type) {
    case 'hero':
      return <HeroFields b={block} set={set} />;
    case 'bannerSlider':
      return <BannerSliderFields b={block} set={set} />;
    case 'calculator':
      return <CalculatorFields b={block} set={set} />;
    case 'steps':
      return <StepsFields b={block} set={set} />;
    case 'features':
      return <FeaturesFields b={block} set={set} />;
    case 'cards':
      return <CardsFields b={block} set={set} />;
    case 'stats':
      return <StatsFields b={block} set={set} />;
    case 'testimonials':
      return <TestimonialsFields b={block} set={set} />;
    case 'richText':
      return <RichTextFields b={block} set={set} />;
    case 'imageText':
      return <ImageTextFields b={block} set={set} />;
    case 'cta':
      return <CtaBlockFields b={block} set={set} />;
    case 'faqList':
      return <FaqFields b={block} set={set} />;
    case 'storeGrid':
      return <StoreGridFields b={block} set={set} />;
    case 'countryGrid':
      return <CountryGridFields b={block} set={set} />;
    case 'contactInfo':
      return <ContactInfoFields b={block} set={set} />;
    case 'contactForm':
      return <ContactFormFields b={block} set={set} />;
    case 'logoStrip':
      return <LogoStripFields b={block} set={set} />;
    default:
      return <p className="text-sm text-red-600">This section type is not supported yet.</p>;
  }
}

/** Anchor field shared by all sections (for in-page links like /#calc). */
export function AnchorField({ value, onChange }: { value?: string; onChange: (v: string) => void }) {
  return (
    <TextField
      label="Section link name (optional)"
      help="Lets you link straight to this section, e.g. “calc” makes /page#calc. Lower-case words and hyphens only."
      value={value}
      onChange={(v) => onChange(v.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
      path="anchor"
      max={40}
    />
  );
}
