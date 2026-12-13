// Source of the seeded system pages (StorefrontPageInput[]).
// Edit here, then run `node assets/tools/content/build.mjs` to regenerate
// apps/api/src/seed/content/pages.json. After launch, content is edited in Admin.
import { POLICIES } from './policies.mjs';

/** Image reference to a file in code/assets/media/<folder>/<file>. */
export const img = (folder, file, alt, width, height) => ({ url: `media:${folder}/${file}`, alt, width, height });

const SIGNUP = { label: 'Get my free Indian address', href: '/signup' };
const RATES = { label: 'Check shipping rates', href: '/rates' };

const hiw = (file, alt) => img('how-it-works', file, alt, 1200, 900);

const STEPS_SHORT = [
  { title: 'Sign up free', text: 'Create your account and get a personal Indian address with your own Suite ID in under a minute.', image: hiw('how-it-works-step-signup.webp', 'Phone showing a new TwoRoutes account with an Indian address and Suite ID') },
  { title: 'Shop any Indian store', text: 'Use your TwoRoutes address at checkout on Indian websites. Always add your Suite ID so we know it is yours.', image: hiw('how-it-works-step-shop.webp', 'Shopping bag and online store cart with items from India') },
  { title: 'We receive and combine', text: 'We photograph, weigh and store your parcels free for 30 days, then pack them into one box to save on shipping.', image: hiw('how-it-works-step-receive.webp', 'Warehouse shelf with parcels being photographed and weighed') },
  { title: 'Ship and track', text: 'Choose Express, Standard or Economy, pay in ₹ or $, and track your box to your door abroad.', image: hiw('how-it-works-step-track.webp', 'Delivery box travelling along a route to a house abroad') },
];

const home = {
  slug: 'home',
  kind: 'system',
  title: 'Shop from India, ship worldwide',
  intro: 'Your own Indian address. Shop any Indian store and we ship your parcels to you abroad.',
  seo: {
    title: 'TwoRoutes: Shop from India & Ship Worldwide',
    description: 'Get a free Indian address, shop any Indian store and ship worldwide. 30 days free storage, combine parcels to save up to 70%, pay in ₹ or $.',
    ogImage: 'media:brand/brand-og-default.png',
    noIndex: false,
  },
  blocks: [
    {
      id: 'hero-slider',
      type: 'bannerSlider',
      placement: 'home_hero',
      fallbackHeading: 'Shop from India. Ship worldwide.',
      fallbackText: 'Your own Indian address. We receive, combine and ship your parcels to you abroad.',
    },
    { id: 'quick-price', type: 'calculator', anchor: 'calculator', heading: 'Check your shipping price in seconds', compact: true },
    {
      id: 'how-steps',
      type: 'steps',
      anchor: 'how-it-works',
      eyebrow: 'How it works',
      heading: 'From an Indian store to your door in 4 steps',
      intro: 'No Indian bank account or local friend needed. We do the receiving, packing and paperwork for you.',
      layout: 'grid',
      items: STEPS_SHORT,
      cta: { label: 'See the full process', href: '/how-it-works' },
      howToSchema: false,
    },
    {
      id: 'your-address',
      type: 'imageText',
      eyebrow: 'Your Indian address',
      heading: 'A real Indian delivery address, just for you',
      html: '<p>When you sign up you get a personal address at our warehouse in India with a unique <strong>Suite ID</strong> (for example TR10001). Paste it into any Indian online store as your delivery address.</p><ul><li>Free to sign up, no monthly fee</li><li>Works with marketplaces, brand websites and small Indian sellers</li><li>We tell you by email and WhatsApp the moment a parcel arrives</li></ul>',
      image: img('home', 'home-address-suite-card.webp', 'Address card showing a TwoRoutes Indian warehouse address with a personal Suite ID', 1200, 900),
      imageSide: 'right',
      cta: SIGNUP,
    },
    {
      id: 'services',
      type: 'cards',
      eyebrow: 'Services',
      heading: 'Everything you need to get your India shopping home',
      tone: 'surface',
      items: [
        { id: 'shop-and-ship', title: 'Shop & Ship', text: 'Buy from any Indian online store with your personal address. We receive, check and store every order.', image: img('services', 'services-card-shop-and-ship.webp', 'Parcels from Indian stores arriving at the TwoRoutes address', 1200, 800), points: [], link: { label: 'Learn more', href: '/services#shop-and-ship' } },
        { id: 'consolidation', title: 'Parcel consolidation', text: 'Several orders? We combine them into one box and remove extra packaging, so you pay for one shipment.', image: img('services', 'services-card-consolidation.webp', 'Three small parcels being combined into one larger box', 1200, 800), points: [], link: { label: 'Learn more', href: '/services#consolidation' } },
        { id: 'gifts', title: 'Gifts & festivals', text: 'Send clothes, packed sweets, books and gifts to family abroad for Diwali, Rakhi, Eid, Christmas and weddings.', image: img('services', 'services-card-gifts.webp', 'Gift box with ribbon and festive lights ready to ship abroad', 1200, 800), points: [], link: { label: 'Learn more', href: '/services#gifts' } },
        { id: 'storage', title: '30 days free storage', text: 'Take your time. Your parcels wait safely in your locker for 30 days at no cost while your other orders arrive.', image: img('services', 'services-card-storage.webp', 'Secure storage locker with labelled parcels and a 30-day calendar', 1200, 800), points: [], link: { label: 'Learn more', href: '/services#storage' } },
      ],
      serviceSchema: false,
    },
    {
      id: 'why-us',
      type: 'features',
      eyebrow: 'Why TwoRoutes',
      heading: 'Why shoppers abroad choose TwoRoutes',
      tone: 'dark',
      columns: 4,
      items: [
        { icon: 'address', title: 'Free Indian address', text: 'No sign-up fee and no monthly charges. You only pay when you ship.' },
        { icon: 'storage', title: '30 days free storage', text: 'Collect all your orders first, then ship them together.' },
        { icon: 'package', title: 'Save up to 70%', text: 'Combining parcels and removing extra packaging cuts your shipping bill.' },
        { icon: 'camera', title: 'Photos of every parcel', text: 'See what arrived before you pay for shipping.' },
        { icon: 'wallet', title: 'Pay in ₹ or $', text: 'Secure payments by card, UPI or net banking through Razorpay.' },
        { icon: 'truck', title: 'Express, Standard or Economy', text: 'Pick the speed and price that suits each shipment.' },
        { icon: 'chat', title: 'Help on WhatsApp', text: 'Chat with real people on WhatsApp, email or live chat.' },
        { icon: 'shield', title: 'No hidden charges', text: 'Every fee is shown before you pay. Duties are estimated up front.' },
      ],
      cta: SIGNUP,
    },
    {
      id: 'stores',
      type: 'storeGrid',
      eyebrow: 'Popular stores',
      heading: "Shop from India's favourite stores",
      limit: 12,
      showFilter: false,
      cta: { label: 'See all stores', href: '/stores' },
    },
    {
      id: 'numbers',
      type: 'stats',
      heading: 'Shipping from India, made simple',
      items: [
        { value: '190+', label: 'Countries you can ship to' },
        { value: '30 days', label: 'Free storage for every parcel' },
        { value: 'Up to 70%', label: 'Saved by combining parcels' },
        { value: '3', label: 'Shipping speeds to choose from' },
      ],
    },
    {
      id: 'destinations',
      type: 'countryGrid',
      eyebrow: 'Where we ship',
      heading: 'Popular destinations',
      intro: 'See delivery times, customs tips and prices for your country.',
      countries: ['US', 'GB', 'AE', 'CA', 'AU', 'SG', 'DE', 'NZ'],
      limit: 8,
      cta: { label: 'All countries', href: '/ship-to' },
    },
    {
      // SAMPLE testimonials — hidden until replaced with real, consented reviews (see research doc §5).
      id: 'reviews',
      type: 'testimonials',
      visible: false,
      heading: 'What our customers say',
      items: [
        { quote: 'I ordered kurtas from three different Indian websites and TwoRoutes sent them in one box. Much cheaper than shipping each one.', name: 'Sample customer', place: 'New Jersey, USA', rating: 5 },
        { quote: 'The parcel photos gave me peace of mind, and the WhatsApp updates meant I always knew where my box was.', name: 'Sample customer', place: 'London, UK', rating: 5 },
        { quote: 'Sent Diwali sweets and gifts to my parents in Dubai. Packed well and arrived in time for the festival.', name: 'Sample customer', place: 'Dubai, UAE', rating: 5 },
      ],
    },
    { id: 'faqs', type: 'faqList', heading: 'Questions? We have answers', categories: [], limit: 6, searchable: false, faqSchema: true },
    {
      id: 'final-cta',
      type: 'cta',
      heading: 'Your Indian address is one minute away',
      text: 'Sign up free, start shopping today and ship when you are ready.',
      primaryCta: SIGNUP,
      secondaryCta: RATES,
      tone: 'orange',
    },
  ],
};

const howItWorks = {
  slug: 'how-it-works',
  kind: 'system',
  title: 'How TwoRoutes works',
  intro: 'From an Indian online store to your door abroad in five simple steps.',
  heroImage: img('how-it-works', 'how-it-works-step-shop.webp', 'Shopping bag and online store cart with items from India', 1200, 900),
  seo: {
    title: 'How to Shop from India & Ship Abroad',
    description: 'Sign up free, shop Indian stores with your TwoRoutes address and we receive, combine and ship your parcels worldwide. See the 5 easy steps.',
    noIndex: false,
  },
  blocks: [
    {
      id: 'steps',
      type: 'steps',
      heading: 'Five steps from India to your door',
      intro: 'Most customers finish step 1 in under a minute. You only pay when you ship.',
      layout: 'timeline',
      howToSchema: true,
      items: [
        { title: 'Sign up and get your Indian address', text: 'Create a free account. You instantly get a personal Indian address with your own Suite ID (for example TR10001). Find it any time under "My Indian Address" in your account.', image: hiw('how-it-works-step-signup.webp', 'Phone showing a new TwoRoutes account with an Indian address and Suite ID') },
        { title: 'Shop at any Indian online store', text: 'Use your TwoRoutes address as the delivery address and always include your Suite ID. Tip: add the tracking number under "Expected parcels" so we can match it even faster.', image: hiw('how-it-works-step-shop.webp', 'Shopping bag and online store cart with items from India') },
        { title: 'We receive, photograph and store', text: 'When your parcel arrives we weigh and measure it, take photos and place it in your locker. You get an alert by email and WhatsApp. Storage is free for 30 days.', image: hiw('how-it-works-step-receive.webp', 'Warehouse shelf with parcels being photographed and weighed') },
        { title: 'Create a shipment and pay', text: 'Select the parcels to send, choose Express, Standard or Economy, fill in the simple customs form and pay in ₹ or $. Combining parcels into one box usually saves a lot.', image: hiw('how-it-works-step-ship.webp', 'Parcels packed into one box with a shipping label and payment confirmation') },
        { title: 'Track until delivery', text: 'We pack your box carefully and hand it to our courier partner. Follow every step on the tracking page until it reaches your door.', image: hiw('how-it-works-step-track.webp', 'Delivery box travelling along a route to a house abroad') },
      ],
      cta: SIGNUP,
    },
    {
      id: 'tips',
      type: 'features',
      eyebrow: 'Good to know',
      heading: 'Tips for a smooth first shipment',
      tone: 'surface',
      columns: 3,
      items: [
        { icon: 'tag', title: 'Always add your Suite ID', text: 'Put it in address line 1 or next to your name so we can match the parcel to you straight away.' },
        { icon: 'check', title: 'Pre-alert your parcels', text: 'Add the store and tracking number under "Expected parcels". It speeds up check-in.' },
        { icon: 'shield', title: 'Check restricted items first', text: 'Some items cannot fly or are restricted in your country. See the prohibited items list before you buy.' },
        { icon: 'box', title: 'Wait, then combine', text: 'Let all your orders arrive within your 30 free days, then ship them together for the best price.' },
        { icon: 'tag', title: 'Keep invoices handy', text: 'Store invoices help us fill the customs form correctly and help your parcel clear customs faster.' },
        { icon: 'support', title: 'Indian phone number?', text: 'Some stores ask for an Indian mobile number. Use the number shown with your TwoRoutes address.' },
      ],
    },
    { id: 'faqs', type: 'faqList', heading: 'Questions about getting started', categories: ['Getting started', 'Shipping & delivery'], limit: 8, searchable: false, faqSchema: true },
    { id: 'cta', type: 'cta', heading: 'Ready to shop from India?', text: 'Get your free Indian address now. It takes less than a minute.', primaryCta: SIGNUP, secondaryCta: RATES, tone: 'dark' },
  ],
};

const services = {
  slug: 'services',
  kind: 'system',
  title: 'Our services',
  intro: 'Simple, transparent shipping from India to the world.',
  seo: {
    title: 'Shop & Ship, Consolidation & Gift Shipping',
    description: 'Personal Indian address, parcel consolidation to save on shipping, 30 days free storage and gift delivery from India to 190+ countries.',
    noIndex: false,
  },
  blocks: [
    {
      id: 'services',
      type: 'cards',
      heading: 'What we do for you',
      intro: 'One account covers everything: your Indian address, your locker, packing, customs paperwork and delivery.',
      tone: 'light',
      serviceSchema: true,
      items: [
        {
          id: 'shop-and-ship',
          title: 'Shop & Ship',
          text: 'Buy from any Indian online store using your personal TwoRoutes address. We receive your orders, check the outside of every parcel, take photos and keep everything safe in your locker until you are ready to ship.',
          image: img('services', 'services-card-shop-and-ship.webp', 'Parcels from Indian stores arriving at the TwoRoutes address', 1200, 800),
          points: ['Personal Indian address with Suite ID', 'Email and WhatsApp alert for every arrival', 'Photos and weight of every parcel', 'Works with marketplaces and brand websites'],
          link: SIGNUP,
        },
        {
          id: 'consolidation',
          title: 'Parcel consolidation',
          text: 'Waiting for several orders? We combine them into one sturdy box and remove bulky store packaging when it is safe to do so. You pay for one shipment instead of many and see the price before and after combining.',
          image: img('services', 'services-card-consolidation.webp', 'Three small parcels being combined into one larger box', 1200, 800),
          points: ['Save up to 70% on shipping', 'Price shown before and after combining', 'Repacking and extra protection on request', 'Fragile items wrapped with care'],
          link: RATES,
        },
        {
          id: 'gifts',
          title: 'Gifts & festivals',
          text: 'Send clothes, packed sweets, books, puja items and gifts to family and friends abroad for Diwali, Rakhi, Eid, Christmas, birthdays and weddings. We help you describe items correctly on the customs form.',
          image: img('services', 'services-card-gifts.webp', 'Gift box with ribbon and festive lights ready to ship abroad', 1200, 800),
          points: ['Express delivery for festival deadlines', 'Help with customs descriptions', 'Optional insurance for valuable items', 'Festival cut-off dates announced early'],
          link: { label: 'See delivery times', href: '/rates' },
        },
        {
          id: 'storage',
          title: 'Free storage locker',
          text: 'Every parcel gets 30 days of free storage from the day it arrives. Shop at your own pace, then ship everything together. After 30 days a small daily storage fee applies, shown in your account.',
          image: img('services', 'services-card-storage.webp', 'Secure storage locker with labelled parcels and a 30-day calendar', 1200, 800),
          points: ['30 days free per parcel', 'Reminders before free storage ends', 'Secure, CCTV-monitored warehouse', 'Manage everything online'],
          link: SIGNUP,
        },
      ],
    },
    {
      id: 'speeds',
      type: 'features',
      eyebrow: 'Shipping options',
      heading: 'Choose your speed',
      intro: 'Delivery times are typical working days after your box leaves our warehouse. Customs checks can add time.',
      tone: 'surface',
      columns: 3,
      items: [
        { icon: 'plane', title: 'Express · 4–6 days', text: 'Fastest door-to-door courier delivery with full tracking. Best for gifts and urgent orders.' },
        { icon: 'truck', title: 'Standard · 7–10 days', text: 'A good balance of price and speed with tracking to your door.' },
        { icon: 'money', title: 'Economy · 12–15 days', text: 'Lowest price for heavier boxes when you are not in a hurry.' },
      ],
      cta: RATES,
    },
    {
      id: 'extras',
      type: 'features',
      eyebrow: 'Extras',
      heading: 'Little things that make a big difference',
      tone: 'light',
      columns: 4,
      items: [
        { icon: 'camera', title: 'Parcel photos', text: 'See every parcel as it arrives in your locker.' },
        { icon: 'box', title: 'Repacking', text: 'Smaller, lighter boxes mean lower shipping costs.' },
        { icon: 'shield', title: 'Shipment insurance', text: 'Optional cover for valuable items, chosen at checkout.' },
        { icon: 'tag', title: 'Customs paperwork', text: 'We prepare the invoice and declaration with you.' },
      ],
    },
    { id: 'cta', type: 'cta', heading: 'Start shopping from India today', text: 'Free sign-up. Pay only when you ship.', primaryCta: SIGNUP, secondaryCta: { label: 'How it works', href: '/how-it-works' }, tone: 'dark' },
  ],
};

const about = {
  slug: 'about',
  kind: 'system',
  title: 'About TwoRoutes',
  intro: 'Bringing India closer to you, wherever you live.',
  heroImage: img('about', 'about-story-india-to-world.webp', 'Illustrated route from India to cities around the world', 1600, 1000),
  seo: {
    title: 'About Us: Shop & Ship from India to the World',
    description: 'TwoRoutes helps Indians abroad and lovers of Indian products shop from Indian stores with a personal address, a secure warehouse and trusted couriers.',
    noIndex: false,
  },
  blocks: [
    {
      id: 'story',
      type: 'imageText',
      eyebrow: 'Our story',
      heading: 'Why we started TwoRoutes',
      html: '<p>Millions of Indians live abroad, and many more people around the world love Indian clothes, books, beauty products, snacks and handicrafts. Yet most Indian online stores only deliver inside India.</p><p>TwoRoutes closes that gap. We give every customer a personal Indian address, receive their orders at our warehouse, combine them to save money and ship them worldwide with trusted courier partners. Two routes, one promise: <strong>shop like you are home, receive wherever you are.</strong></p>',
      image: img('about', 'about-story-india-to-world.webp', 'Illustrated route from India to cities around the world', 1600, 1000),
      imageSide: 'right',
    },
    {
      id: 'values',
      type: 'features',
      eyebrow: 'What we stand for',
      heading: 'Our promises to you',
      tone: 'surface',
      columns: 4,
      items: [
        { icon: 'money', title: 'Honest pricing', text: 'Every fee is shown before you pay. No hidden charges, ever.' },
        { icon: 'heart', title: 'Careful handling', text: 'Every parcel is photographed, weighed and stored safely.' },
        { icon: 'user', title: 'Real people', text: 'Our support team is a chat, email or WhatsApp message away.' },
        { icon: 'lock', title: 'Your data, protected', text: 'We follow Indian data protection law and never sell your data.' },
      ],
    },
    {
      id: 'how',
      type: 'richText',
      heading: 'How we work',
      html: '<p>Our team in India receives, checks and packs your parcels. We work with established international courier partners for Express, Standard and Economy delivery, and we help you complete the customs paperwork your country needs.</p><p>Payments are processed securely by Razorpay, a licensed Indian payment gateway. We never see or store your card details. Read more in our <a href="/privacy">Privacy Policy</a> and <a href="/terms">Terms &amp; Conditions</a>.</p>',
    },
    { id: 'cta', type: 'cta', heading: 'Join TwoRoutes for free', text: 'Your Indian address is ready in under a minute.', primaryCta: SIGNUP, secondaryCta: { label: 'Contact us', href: '/contact' }, tone: 'dark' },
  ],
};

const rates = {
  slug: 'rates',
  kind: 'system',
  title: 'Shipping rates & calculator',
  intro: 'Enter your parcel details to compare Express, Standard and Economy. Switch between ₹ and $ any time.',
  heroImage: img('rates', 'rates-hero-calculator.webp', 'Shipping calculator with a parcel, scale and price in rupees and dollars', 1600, 900),
  seo: {
    title: 'Shipping Rates from India & Price Calculator',
    description: 'Instant shipping price from India to the USA, UK, UAE, Canada, Australia and more. Compare Express, Standard and Economy in ₹ or $.',
    noIndex: false,
  },
  blocks: [
    { id: 'calculator', type: 'calculator', anchor: 'calculator', heading: 'Get an instant price', compact: false },
    {
      id: 'how-priced',
      type: 'features',
      eyebrow: 'How pricing works',
      heading: 'How your shipping price is worked out',
      tone: 'surface',
      columns: 3,
      items: [
        { icon: 'box', title: 'Volumetric weight', text: 'Length × width × height in cm ÷ 5000. Large, light boxes are charged by size.' },
        { icon: 'package', title: 'Chargeable weight', text: 'The higher of actual and volumetric weight, rounded up to the next 0.5 kg.' },
        { icon: 'money', title: 'What is included', text: 'Freight, fuel surcharge, handling and GST. Import duty is paid by the receiver and shown as an estimate.' },
      ],
    },
    {
      id: 'example',
      type: 'richText',
      heading: 'A quick example',
      html: '<p>Your box measures 40 × 30 × 20 cm and weighs 3.2 kg.</p><ul><li>Volumetric weight = 40 × 30 × 20 ÷ 5000 = <strong>4.8 kg</strong></li><li>Actual weight = 3.2 kg</li><li>Chargeable weight = the higher one, rounded up = <strong>5 kg</strong></li></ul><p>That is why combining parcels and removing bulky store boxes saves money: a smaller box means a lower chargeable weight. Final prices are confirmed after we pack your box. If the packed box is lighter than your estimate, we refund the difference to your wallet.</p><p>Duties and taxes in your country are set by your government and paid by the receiver. Read our <a href="/blog/customs-duty-guide-shipping-from-india">customs duty guide</a> and the <a href="/prohibited-items">prohibited items list</a> before you buy.</p>',
    },
    { id: 'faqs', type: 'faqList', heading: 'Pricing and payment questions', categories: ['Pricing & payment', 'Customs & duties'], limit: 8, searchable: false, faqSchema: true },
    { id: 'cta', type: 'cta', heading: 'Happy with the price?', text: 'Sign up free and start shopping. You pay for shipping only when your box is ready.', primaryCta: SIGNUP, tone: 'orange' },
  ],
};

const contact = {
  slug: 'contact',
  kind: 'system',
  title: 'Contact us',
  intro: 'We usually reply within one working day. For the fastest help, message us on WhatsApp.',
  heroImage: img('contact', 'contact-hero-support.webp', 'Support agent with chat, email and WhatsApp message bubbles', 1600, 900),
  seo: {
    title: 'Contact Us: WhatsApp, Email & Phone Support',
    description: 'Talk to TwoRoutes by WhatsApp, email or phone, or send us a message. We reply within one working day. Grievance Officer details inside.',
    noIndex: false,
  },
  blocks: [
    { id: 'contact-info', type: 'contactInfo', heading: 'Reach us', showMap: true, showHours: true },
    { id: 'contact-form', type: 'contactForm', heading: 'Send us a message', intro: 'Tell us your Suite ID if you have one, so we can help faster.' },
    {
      id: 'grievance',
      type: 'richText',
      anchor: 'grievance-officer',
      heading: 'Grievance Officer',
      html: '<p>If you are not happy with how we handled your complaint, please write to our Grievance Officer:</p><p><strong>[Grievance Officer full name]</strong>, [Designation]<br>[Legal entity name]<br>[Registered office address]<br>Email: <a href="mailto:[grievance@tworoutes.in]">[grievance@tworoutes.in]</a> · Phone: [+91 XXXXX XXXXX]<br>Working hours: [Monday to Saturday, 10:00 to 18:00 IST]</p><p>We acknowledge every complaint within 48 hours and aim to resolve it within 15 days (and in any case within one month). See our <a href="/privacy">Privacy Policy</a> and <a href="/terms">Terms &amp; Conditions</a> for details.</p>',
    },
    { id: 'faqs', type: 'faqList', heading: 'Quick answers', categories: ['Account & support'], limit: 4, searchable: false, faqSchema: true },
  ],
};

const stores = {
  slug: 'stores',
  kind: 'system',
  title: 'Indian stores you can shop',
  intro: 'Use your TwoRoutes address on any Indian online store. Here are some favourites to get you started.',
  seo: {
    title: 'Popular Indian Online Stores to Shop Abroad',
    description: 'Shop fashion, beauty, books, electronics, Ayurveda and snacks from popular Indian stores and ship worldwide with your TwoRoutes address.',
    noIndex: false,
  },
  blocks: [
    { id: 'stores', type: 'storeGrid', heading: 'Shop by category', limit: 200, showFilter: true },
    {
      id: 'tips',
      type: 'richText',
      heading: 'Tips for shopping Indian stores from abroad',
      html: '<ul><li><strong>Use your full TwoRoutes address</strong> with your Suite ID at checkout.</li><li><strong>Payment:</strong> many Indian stores accept international cards; some only accept Indian cards or UPI. If one store refuses your card, try another store or payment option.</li><li><strong>Phone number:</strong> if a store needs an Indian mobile number for delivery, use the number shown with your TwoRoutes address.</li><li><strong>Check restricted items</strong> on our <a href="/prohibited-items">prohibited items</a> page before you buy, especially food, liquids, medicines and batteries.</li><li><strong>Returns:</strong> if you need to return an item to an Indian seller, tell us before you ship it abroad. Returns are much easier inside India.</li></ul><p>We are not affiliated with the stores listed. Store names belong to their owners and are shown only to help you find where to shop.</p>',
    },
    { id: 'cta', type: 'cta', heading: 'Get your Indian address and start shopping', primaryCta: SIGNUP, tone: 'orange' },
  ],
};

const faqs = {
  slug: 'faqs',
  kind: 'system',
  title: 'Help centre & FAQs',
  intro: 'Answers about your Indian address, shipping, prices, customs and your account.',
  seo: {
    title: 'FAQs: Shopping & Shipping from India',
    description: 'Answers about your Indian address, Suite ID, delivery times, shipping prices, customs duty, prohibited items, storage, payments and refunds.',
    noIndex: false,
  },
  blocks: [
    { id: 'faq-all', type: 'faqList', heading: 'Frequently asked questions', categories: [], limit: 50, searchable: true, faqSchema: true },
    { id: 'cta', type: 'cta', heading: 'Still need help?', text: 'Message us on WhatsApp or send us a note. Real people reply within one working day.', primaryCta: { label: 'Contact us', href: '/contact' }, secondaryCta: { label: 'Read our guides', href: '/blog' }, tone: 'light' },
  ],
};

const blog = {
  slug: 'blog',
  kind: 'system',
  title: 'Shipping guides & tips',
  intro: 'Practical guides to shopping from India and shipping abroad: customs, prices, festivals and more.',
  seo: {
    title: 'Guides to Shopping & Shipping from India',
    description: 'Simple guides on shipping from India to the USA, UK, UAE and more: customs duty, volumetric weight, food and Ayurveda rules, Diwali gifts.',
    noIndex: false,
  },
  blocks: [{ id: 'cta', type: 'cta', heading: 'Ready to try it?', text: 'Get a free Indian address and ship your first box.', primaryCta: SIGNUP, tone: 'dark' }],
};

const prohibited = {
  slug: 'prohibited-items',
  kind: 'system',
  title: 'Prohibited & restricted items',
  intro: 'Please check this list before you buy. The same list is used when you fill in the customs form.',
  seo: {
    title: 'Prohibited & Restricted Items from India',
    description: 'What you cannot ship from India, and what needs extra checks by country: batteries, liquids, food, medicines, Ayurveda, seeds and more.',
    noIndex: false,
  },
  blocks: [
    {
      id: 'intro',
      type: 'richText',
      heading: 'Why some items cannot be shipped',
      html: '<p>Airlines, courier companies, Indian export law and the customs rules of your country all limit what can travel by air. Items marked <strong>Not allowed</strong> will not be shipped. Items marked <strong>Allowed with checks</strong> may need an invoice, a prescription, special packing or may be accepted only in some countries.</p><ul><li><strong>Food:</strong> sealed, factory-packed and labelled food with an ingredient list and expiry date is usually fine. Homemade food, meat, dairy (including ghee and paneer), fresh fruit, vegetables and seeds are restricted in many countries such as Australia, New Zealand, the USA and Canada.</li><li><strong>Medicines and Ayurveda:</strong> personal quantities may be allowed with a prescription and a store invoice. Rules differ by country and customs may hold or destroy medicines. Read our <a href="/blog/ship-ayurveda-food-medicines-from-india">guide to food, Ayurveda and medicines</a>.</li><li><strong>Batteries and electronics:</strong> devices with built-in batteries can usually be shipped by courier; loose lithium batteries and power banks cannot.</li><li><strong>Liquids and cosmetics:</strong> flammable liquids, aerosols and alcohol-based perfumes are restricted on aircraft.</li></ul><p>If we find a prohibited item in your parcel, we will contact you. It may be returned to the seller in India at your cost or disposed of as required by law. Full details are in our <a href="/terms">Terms &amp; Conditions</a>.</p>',
    },
    { id: 'cta', type: 'cta', heading: 'Not sure about an item?', text: 'Ask us before you buy. We are happy to check.', primaryCta: { label: 'Ask on WhatsApp or email', href: '/contact' }, tone: 'light' },
  ],
};

const shipTo = {
  slug: 'ship-to',
  kind: 'system',
  title: 'Countries we ship to',
  intro: 'Shop from India and ship to your country with Express, Standard or Economy delivery.',
  heroImage: img('ship-to', 'ship-to-cover-world-desktop.webp', 'World map with delivery routes from India to other countries', 1920, 640),
  seo: {
    title: 'Ship from India to 190+ Countries',
    description: 'See delivery times, customs tips and prices for shipping from India to your country. Free Indian address, 30 days storage, pay in ₹ or $.',
    noIndex: false,
  },
  blocks: [
    {
      id: 'countries',
      type: 'countryGrid',
      heading: 'Choose your country',
      intro: 'Pick your country to see delivery times, customs notes and an instant price.',
      countries: [],
      limit: 250,
    },
    { id: 'calculator', type: 'calculator', anchor: 'calculator', heading: 'Get an instant price for your country', compact: true },
    {
      id: 'why',
      type: 'features',
      heading: 'Why ship from India with TwoRoutes',
      tone: 'surface',
      columns: 3,
      items: [
        { icon: 'storage', title: '30 days free storage', text: 'Wait for all your orders, then ship together.' },
        { icon: 'package', title: 'Combine and save', text: 'One box instead of many saves up to 70%.' },
        { icon: 'tag', title: 'Customs made simple', text: 'We prepare the invoice and declaration with you. Duties are estimated before you pay.' },
      ],
    },
    {
      id: 'customs-note',
      type: 'richText',
      heading: 'Customs and duties',
      html: '<p>Import duty and taxes are set by the destination country and are usually paid by the receiver on delivery. Thresholds and rules change from time to time, so we show an estimate before you pay. Check the <a href="/prohibited-items">prohibited items list</a> and read our <a href="/blog/customs-duty-guide-shipping-from-india">customs duty guide</a> for more.</p>',
    },
    { id: 'faqs', type: 'faqList', heading: 'Shipping questions', categories: ['Shipping & delivery', 'Customs & duties'], limit: 6, searchable: false, faqSchema: true },
    { id: 'cta', type: 'cta', heading: 'Start shopping from India', text: 'Your free Indian address is ready in under a minute.', primaryCta: SIGNUP, secondaryCta: RATES, tone: 'dark' },
  ],
};

export const PAGES = [home, howItWorks, services, about, rates, contact, stores, faqs, blog, prohibited, shipTo, ...POLICIES];
