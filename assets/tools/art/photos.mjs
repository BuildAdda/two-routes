// Photo-based artwork. Each entry replaces the illustrated scene with the same file name.
// Photos live in assets/sources/photos/ (free Pexels licence, see sources/photos/CREDITS.md).
// Fields: photo file, `pos` = CSS object-position (which part of the photo to keep when cropping),
// `flip` = mirror horizontally (used so the subject sits on the right of desktop banners, where the
// website does NOT draw text), `tint` = dark wash strength 0–1 (default none — Minimalism keeps photos bright),
// optional sticker `badge`.
import { badge } from './lib.mjs';

const P = (k, id) => `${k}-pexels-${id}.jpg`;

/** Desktop banner: website draws text over the left ~45%, so keep the subject right and add a sticker. */
function bannerPair(key, alt, photo, { pos = '50% 50%', mobilePos = pos, flip = false, tint = 0, sticker } = {}) {
  return [
    {
      folder: 'banners', name: `banners-${key}-desktop.webp`, w: 1920, h: 640, alt: `${alt} (desktop banner)`,
      photo, pos, flip, tint, fadeLeft: true,
      badge: sticker && { cx: 1760, cy: 150, r: 104, ...sticker },
    },
    {
      folder: 'banners', name: `banners-${key}-mobile.webp`, w: 800, h: 1000, alt: `${alt} (mobile banner)`,
      photo, pos: mobilePos, flip, tint, fadeBottom: true,
      badge: sticker && { cx: 660, cy: 150, r: 104, ...sticker },
    },
  ];
}

export const PHOTO_SCENES = [
  ...bannerPair(
    'home-hero-festive-shopping',
    'Two smiling women in festive Indian clothes holding gifts, with a 190+ countries badge',
    P('festive-women-gifts', 7686131),
    { pos: '20% 18%', mobilePos: '30% 40%', flip: true, sticker: { big: '190+', bottom: 'COUNTRIES' } },
  ),
  ...bannerPair(
    'home-hero-consolidation-save',
    'Man sealing several cardboard boxes with tape, with a Save up to 70% badge',
    P('packing-boxes-tape', 4506273),
    { pos: '70% 50%', mobilePos: '62% 50%', sticker: { top: 'SAVE UP TO', big: '70%' } },
  ),
  ...bannerPair(
    'home-hero-free-storage',
    'Long warehouse aisle with shelves full of parcels, with a 30 days free badge',
    P('warehouse-aisle', 5775099),
    { pos: '50% 60%', sticker: { top: '30 DAYS', big: 'FREE', bottom: 'STORAGE' } },
  ),
  ...bannerPair(
    'home-hero-pay-inr-usd',
    'Smiling woman paying for an order on her phone with a card',
    P('phone-card-payment', 36697447),
    { pos: '30% 22%', mobilePos: '40% 40%', flip: true, sticker: { top: 'PAY IN', big: '₹ / $' } },
  ),
  ...bannerPair(
    'dashboard-combine-tip',
    'Woman packing parcels into one box among a stack of boxes, with a Save more badge',
    P('packing-small-business', 7289727),
    { pos: '60% 22%', mobilePos: '60% 45%', sticker: { top: 'SAVE', big: 'MORE' } },
  ),

  // Page images (rounded cards on the website, no text over them).
  { folder: 'about', name: 'about-story-india-to-world.webp', w: 1600, h: 1000, alt: 'Gateway of India in Mumbai at sunset with boats in the harbour', photo: P('gateway-of-india', 36874536), pos: '50% 50%' },
  { folder: 'contact', name: 'contact-hero-support.webp', w: 1600, h: 900, alt: 'Customer support agent with a headset helping a customer', photo: P('support-agent', 8866740), pos: '70% 40%' },
  { folder: 'rates', name: 'rates-hero-calculator.webp', w: 1600, h: 900, alt: 'Parcel being packed carefully with protective filling before weighing', photo: P('packing-parcel', 7464407), pos: '50% 50%' },
  { folder: 'ship-to', name: 'ship-to-cover-world-desktop.webp', w: 1920, h: 640, alt: 'World map of the Indian Ocean with small ships and pins (desktop banner)', photo: P('world-map-indian-ocean', 8828447), pos: '50% 55%', },
  { folder: 'ship-to', name: 'ship-to-cover-world-mobile.webp', w: 800, h: 1000, alt: 'World map of the Indian Ocean with small ships and pins (mobile banner)', photo: P('world-map-indian-ocean', 8828447), pos: '45% 50%', },

  { folder: 'services', name: 'services-card-shop-and-ship.webp', w: 1200, h: 800, alt: 'Stack of delivered parcels waiting at a doorway', photo: P('parcels-doorway', 6169014), pos: '50% 50%' },
  { folder: 'services', name: 'services-card-consolidation.webp', w: 1200, h: 800, alt: 'Packer sealing a large carton with a tape gun', photo: P('tape-gun-boxes', 4246118), pos: '50% 60%' },
  { folder: 'services', name: 'services-card-storage.webp', w: 1200, h: 800, alt: 'Cardboard boxes stored on tall warehouse shelves', photo: P('warehouse-shelves', 27111449), pos: '50% 50%' },
  { folder: 'services', name: 'services-card-gifts.webp', w: 1200, h: 800, alt: 'Festive gift boxes with marigolds and lights ready to send abroad', photo: P('diwali-gift-tray', 8819577), pos: '40% 50%' },

  { folder: 'how-it-works', name: 'how-it-works-step-signup.webp', w: 1200, h: 900, alt: 'Smiling young man signing up on his phone', photo: P('man-smiling-phone', 4307663), pos: '55% 40%' },
  { folder: 'how-it-works', name: 'how-it-works-step-shop.webp', w: 1200, h: 900, alt: 'Shopping online on a phone and paying with a card', photo: P('phone-shopping', 230544), pos: '50% 50%' },
  { folder: 'how-it-works', name: 'how-it-works-step-receive.webp', w: 1200, h: 900, alt: 'Warehouse worker scanning a parcel as it arrives', photo: P('warehouse-scanning', 4483942), pos: '35% 40%' },
  { folder: 'how-it-works', name: 'how-it-works-step-ship.webp', w: 1200, h: 900, alt: 'Parcel being sealed with tape before it ships', photo: P('sealing-box', 6169036), pos: '50% 50%' },
  { folder: 'how-it-works', name: 'how-it-works-step-track.webp', w: 1200, h: 900, alt: 'Courier handing a parcel to a smiling customer at her door', photo: P('courier-doorstep', 6721897), pos: '55% 45%' },

  { folder: 'blog', name: 'blog-cover-ayurveda-food-rules.webp', w: 1200, h: 630, alt: 'Bowls of colourful Indian spice powders', photo: P('indian-spices', 31280796), pos: '50% 50%' },
  { folder: 'blog', name: 'blog-cover-customs-duty-guide.webp', w: 1200, h: 630, alt: 'Container port with cranes at sunset', photo: P('container-port', 33587048), pos: '50% 55%' },
  { folder: 'blog', name: 'blog-cover-diwali-gifts-abroad.webp', w: 1200, h: 630, alt: 'Clay diyas glowing on Diwali night', photo: P('diwali-diyas', 40914308), pos: '50% 50%' },
  { folder: 'blog', name: 'blog-cover-indian-stores-abroad.webp', w: 1200, h: 630, alt: 'Woman shopping online on a laptop with a card at home', photo: P('online-shopping-laptop', 6207724), pos: '55% 45%' },
  { folder: 'blog', name: 'blog-cover-ship-india-to-usa.webp', w: 1200, h: 630, alt: 'Airplane wing above the clouds on a long-haul flight', photo: P('plane-wing-clouds', 33976726), pos: '40% 50%' },
  { folder: 'blog', name: 'blog-cover-volumetric-weight.webp', w: 1200, h: 630, alt: 'Measuring tape extended to measure a parcel', photo: P('tape-measure', 39901273), pos: '55% 50%' },
];

/** Inline SVG sticker for a photo scene (reuses the illustration kit's starburst badge). */
export function photoBadge(b) {
  if (!b) return '';
  const { cx, cy, r, ...opts } = b;
  // Guide v2.2 colours: warning amber + ink, a little smaller than the old illustrated stickers.
  return badge(cx, cy, r * 0.85, { fill: '#f59e0b', ink: '#111827', rotate: -8, ...opts });
}
