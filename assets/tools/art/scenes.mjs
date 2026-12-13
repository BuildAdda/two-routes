// All TwoRoutes raster artwork, described as SVG scenes.
// Each scene: { folder, name (final file name), w, h, alt, svg }. Output format comes from the extension.
import {
  C, text, g, darkBg, lightBg, shadow, box, pin, plane, route, globe, phone, bag, house, shelf, camera, scale,
  calendar, coin, gift, badge, pill, truck, bubble, diya, lights, sparkle, card, payCard, check,
} from './lib.mjs';

// ------------------------------------------------------------------ banner art
// Each art function draws around a centre (0,0) in a ~760×520 box so it can be
// placed on the right of the desktop banner and in the top of the mobile one.

const festiveArt = () => `
${globe(0, 10, 200, { fill: '#123a66', line: '#5fb7ad', land: '#1d4f7c' })}
${route('M-330 150 C-250 -120 60 -260 300 -120', C.orange, 5)}
${route('M-330 150 C-200 40 180 40 320 120', '#ffd166', 4, '8 12', 0.8)}
${plane(300, -120, 1.1, 35)}
${pin(-330, 150, 1.2, C.orange)}
${shadow(-120, 240, 190, 18, 0.35)}
${gift(-250, 110, 130, { body: C.teal, ribbon: C.orange })}
${bag(-90, 110, 120, 130, { fill: C.orange, handle: '#fff' })}
${box(50, 130, 140, 110)}
${diya(-300, 248, 70)}${diya(250, 250, 64)}
${sparkle(-180, -170, 16)}${sparkle(150, -210, 12, '#fff')}${sparkle(260, 40, 10)}${sparkle(-60, -40, 9, '#fff')}`;

const consolidateArt = () => `
${shadow(-200, 215, 150, 14, 0.35)}${shadow(190, 222, 190, 18, 0.35)}
${box(-330, 40, 110, 90)}${box(-200, 70, 100, 70)}${box(-320, 140, 130, 80)}${box(-170, 150, 90, 70)}
${route('M-60 120 C-10 60 40 60 70 110', '#ffd166', 6, '2 14')}
<path d="M60 92 l26 22 l-32 10Z" fill="#ffd166"/>
${box(80, 10, 230, 210)}
${check(300, 20, 34)}
${pill(90, 250, 'One box, one bill', { size: 24, fill: C.teal, ink: '#fff' })}`;

const storageArt = () => `
${shadow(-60, 255, 260, 20, 0.35)}
${shelf(-300, -200, 360, 450, 3)}
${calendar(110, -140, 210, '30', 'DAYS FREE')}
${check(300, 150, 40)}
${sparkle(120, -200, 14)}${sparkle(-330, -220, 10, '#fff')}`;

const payArt = () => `
${payCard(-330, 40, 220, { fill: C.teal, r: -14 })}
${phone(-110, -230, 250, 470, `
<rect x="0" y="0" width="220" height="60" rx="18" fill="${C.navy50}"/>
${text(110, 38, 'Checkout', { size: 20, weight: 800, fill: C.navy, anchor: 'middle' })}
<rect x="20" y="88" width="180" height="46" rx="23" fill="${C.navy50}"/><rect x="24" y="92" width="88" height="38" rx="19" fill="${C.teal}"/>
${text(68, 118, '₹ INR', { size: 17, weight: 800, fill: '#fff', anchor: 'middle' })}${text(156, 118, '$ USD', { size: 17, weight: 800, fill: C.navy, anchor: 'middle' })}
${text(110, 205, '₹ 2,499', { size: 40, weight: 900, fill: C.navy, anchor: 'middle' })}
${text(110, 238, '≈ $ 29.99', { size: 18, weight: 600, fill: C.soft, anchor: 'middle' })}
<rect x="20" y="270" width="180" height="12" rx="6" fill="${C.navy100}"/><rect x="20" y="294" width="120" height="12" rx="6" fill="${C.navy100}"/>
<rect x="20" y="340" width="180" height="56" rx="16" fill="${C.orange}"/>${text(110, 376, 'Pay securely', { size: 19, weight: 800, fill: C.navy, anchor: 'middle' })}`)}
${coin(240, -120, 72, '₹')}${coin(270, 90, 62, '$', { fill: C.teal100, edge: '#8fd3c9', ink: C.navy })}
${sparkle(200, -230, 12, '#fff')}${sparkle(-260, -120, 14)}`;

const dashboardArt = () => `
${shadow(0, 215, 260, 20, 0.35)}
${box(-300, 90, 100, 80)}${box(-180, 110, 80, 60)}${box(-290, 160, 120, 60)}
${route('M-150 60 C-80 -30 0 -30 40 40', '#ffd166', 6, '2 14')}
${box(40, -10, 220, 220)}
${badge(250, -90, 80, { top: 'SAVE', big: 'MORE', fill: C.orange, rotate: 10 })}`;

function bannerPair(key, title, art, alt, { glow = C.teal } = {}) {
  const desk = `${darkBg(1920, 640, { glowX: 1420, glowY: 330, glow })}${g(art(), { x: 1420, y: 330 })}`;
  const mob = `${darkBg(800, 1000, { glowX: 400, glowY: 320, glow })}${g(art(), { x: 400, y: 330, s: 0.92 })}`;
  return [
    { folder: 'banners', name: `banners-${key}-desktop.webp`, w: 1920, h: 640, alt: `${alt} (desktop banner)`, svg: desk, title },
    { folder: 'banners', name: `banners-${key}-mobile.webp`, w: 800, h: 1000, alt: `${alt} (mobile banner)`, svg: mob, title },
  ];
}

const festiveDeco = (w) => lights(w * 0.5, -10, w + 10, 30, 14, 30);

const banners = [
  ...bannerPair(
    'home-hero-festive-shopping',
    'festive',
    () => `${festiveArt()}${badge(-250, -170, 92, { big: '190+', bottom: 'COUNTRIES', rotate: -8 })}`,
    'Festive gifts, shopping bag and parcels in front of a globe with delivery routes from India, with a 190+ countries badge',
    { glow: C.orange },
  ),
  ...bannerPair(
    'home-hero-consolidation-save',
    'consolidate',
    () => `${consolidateArt()}${badge(-250, -150, 100, { top: 'SAVE UP TO', big: '70%', rotate: -8 })}`,
    'Several small parcels combined into one box with a Save up to 70% badge',
  ),
  ...bannerPair(
    'home-hero-free-storage',
    'storage',
    () => `${storageArt()}${badge(300, -150, 70, { big: 'FREE', fill: C.orange, rotate: 12 })}`,
    'Storage shelf with parcels next to a calendar showing 30 days free storage',
  ),
  ...bannerPair(
    'home-hero-pay-inr-usd',
    'pay',
    () => payArt(),
    'Phone checkout screen with a rupee and dollar currency switch, coins and a payment card',
  ),
  ...bannerPair('dashboard-combine-tip', 'dashboard', dashboardArt, 'Small parcels joining into one bigger box with a Save more badge'),
];
// festival lights on the festive banner only (top edge)
banners[0].svg += festiveDeco(1920).replace('<g>', '<g opacity="0.9">');
banners[1].svg += lights(-10, 20, 810, 20, 12, 25);

// ------------------------------------------------------------------ light illustrations

const light = (folder, name, w, h, alt, inner) => ({ folder, name, w, h, alt, svg: `${lightBg(w, h)}${inner}` });

const stepSignup = () => `
${shadow(600, 800, 220, 22)}
${phone(460, 90, 280, 700, `
<rect x="0" y="0" width="246" height="120" rx="26" fill="${C.navy}"/>
${text(123, 58, 'TwoRoutes', { size: 26, weight: 800, fill: '#fff', anchor: 'middle' })}
${text(123, 92, 'Welcome!', { size: 18, weight: 600, fill: C.teal100, anchor: 'middle' })}
${text(24, 170, 'Your Indian address', { size: 18, weight: 800, fill: C.navy })}
<rect x="24" y="190" width="198" height="12" rx="6" fill="${C.navy100}"/><rect x="24" y="214" width="160" height="12" rx="6" fill="${C.navy100}"/><rect x="24" y="238" width="180" height="12" rx="6" fill="${C.navy100}"/>
<rect x="24" y="280" width="198" height="70" rx="16" fill="${C.teal50}"/>${text(123, 310, 'SUITE ID', { size: 14, weight: 800, fill: C.teal700, anchor: 'middle', ls: 2 })}${text(123, 338, 'TR10001', { size: 24, weight: 900, fill: C.navy, anchor: 'middle' })}
<rect x="24" y="380" width="198" height="54" rx="14" fill="${C.orange}"/>${text(123, 414, 'Copy address', { size: 18, weight: 800, fill: C.navy, anchor: 'middle' })}
<rect x="24" y="466" width="140" height="12" rx="6" fill="${C.navy100}"/><rect x="24" y="490" width="190" height="12" rx="6" fill="${C.navy100}"/>`)}
${check(760, 150, 46)}
${pin(330, 380, 1.6, C.orange)}
${sparkle(820, 300, 16, C.orange)}${sparkle(360, 180, 12, C.teal)}`;

const stepShop = () => `
${shadow(600, 790, 330, 24)}
${card(230, 140, 740, 520)}
<rect x="230" y="140" width="740" height="64" rx="18" fill="${C.navy}"/><rect x="230" y="180" width="740" height="24" fill="${C.navy}"/>
<circle cx="268" cy="172" r="8" fill="${C.orange}"/><circle cx="294" cy="172" r="8" fill="#ffd166"/><circle cx="320" cy="172" r="8" fill="${C.teal100}"/>
<rect x="360" y="160" width="420" height="26" rx="13" fill="${C.navy600}"/>
${[0, 1, 2].map((i) => `<rect x="${270 + i * 230}" y="235" width="200" height="200" rx="14" fill="${[C.teal50, C.orange50, C.navy50][i]}"/>
${[
  `<path d="M${330 + i * 230} 270 l30 -10 h20 l30 10 l20 40 l-22 10 l-8 -14 v90 h-60 v-90 l-8 14 l-22 -10Z" fill="${C.teal}"/>`,
  `<rect x="${330 + i * 230}" y="280" width="70" height="110" rx="14" fill="${C.orange}"/><rect x="${348 + i * 230}" y="258" width="34" height="26" rx="6" fill="${C.navy}"/>`,
  `<rect x="${320 + i * 230}" y="270" width="90" height="120" rx="8" fill="${C.navy}"/><rect x="${330 + i * 230}" y="285" width="70" height="8" rx="4" fill="${C.navy100}"/><rect x="${330 + i * 230}" y="302" width="50" height="8" rx="4" fill="${C.navy100}"/>`,
][i]}
<rect x="${290 + i * 230}" y="455" width="140" height="14" rx="7" fill="${C.navy100}"/><rect x="${290 + i * 230}" y="480" width="90" height="14" rx="7" fill="${C.teal}"/>`).join('')}
<rect x="270" y="540" width="660" height="80" rx="16" fill="${C.surface}"/>
${text(300, 572, 'Deliver to', { size: 18, weight: 600, fill: C.soft })}${text(300, 602, 'Suite TR10001 · TwoRoutes, India', { size: 22, weight: 800, fill: C.navy })}
${bag(860, 600, 170, 180, { fill: C.orange, handle: C.navy })}
${sparkle(200, 120, 16, C.orange)}`;

const stepReceive = () => `
${shadow(600, 790, 360, 24)}
${shelf(170, 200, 330, 560, 3)}
${scale(600, 640, 320, '1.2 kg')}
${box(660, 470, 200, 170)}
${camera(800, 230, 170)}
<path d="M840 360 L760 470" stroke="${C.orange}" stroke-width="4" stroke-dasharray="6 8"/>
${card(560, 150, 200, 150, { fill: '#fff' })}<rect x="575" y="165" width="170" height="100" rx="10" fill="${C.teal50}"/>${box(615, 185, 90, 70, { label: false })}<rect x="575" y="275" width="90" height="10" rx="5" fill="${C.navy100}"/>
${check(750, 150, 30)}`;

const stepShip = () => `
${shadow(600, 790, 330, 24)}
${box(240, 330, 380, 430)}
${card(660, 170, 330, 380)}
${text(690, 225, 'Choose speed', { size: 24, weight: 800, fill: C.navy })}
${['Express', 'Standard', 'Economy'].map((s, i) => `<rect x="690" y="${255 + i * 82}" width="270" height="64" rx="14" fill="${i === 0 ? C.teal50 : C.surface}" stroke="${i === 0 ? C.teal : C.navy100}" stroke-width="3"/>
<circle cx="722" cy="${287 + i * 82}" r="12" fill="#fff" stroke="${i === 0 ? C.teal : C.navy100}" stroke-width="4"/>${i === 0 ? `<circle cx="722" cy="${287 + i * 82}" r="6" fill="${C.teal}"/>` : ''}
${text(748, 295 + i * 82, s, { size: 22, weight: 800, fill: C.navy })}`).join('')}
<rect x="690" y="510" width="270" height="0" />
${coin(930, 600, 70, '₹')}${coin(800, 650, 56, '$', { fill: C.teal100, edge: '#8fd3c9' })}
${pill(260, 250, 'Ready to ship', { size: 24, fill: C.navy, ink: '#fff' })}`;

const stepTrack = () => `
${route('M230 600 C380 250 760 220 930 330', C.teal, 6)}
${shadow(300, 735, 160, 16)}${truck(160, 570, 290)}
${plane(600, 270, 1.4, -5, C.navy)}
${shadow(960, 700, 150, 14)}${house(850, 480, 220)}
${pin(960, 430, 1.4, C.orange)}
${card(450, 560, 300, 150)}
${text(475, 605, 'Out for delivery', { size: 22, weight: 800, fill: C.navy })}
<rect x="475" y="625" width="250" height="14" rx="7" fill="${C.navy100}"/><rect x="475" y="625" width="200" height="14" rx="7" fill="${C.teal}"/>
${text(475, 680, 'Arriving today', { size: 18, weight: 600, fill: C.soft })}`;

const howItWorks = [
  light('how-it-works', 'how-it-works-step-signup.webp', 1200, 900, 'Phone showing a new TwoRoutes account with an Indian address and Suite ID', stepSignup()),
  light('how-it-works', 'how-it-works-step-shop.webp', 1200, 900, 'Shopping bag and online store cart with items from India', stepShop()),
  light('how-it-works', 'how-it-works-step-receive.webp', 1200, 900, 'Warehouse shelf with parcels being photographed and weighed', stepReceive()),
  light('how-it-works', 'how-it-works-step-ship.webp', 1200, 900, 'Parcels packed into one box with a shipping label and payment confirmation', stepShip()),
  light('how-it-works', 'how-it-works-step-track.webp', 1200, 900, 'Delivery box travelling along a route to a house abroad', stepTrack()),
];

const services = [
  light('services', 'services-card-shop-and-ship.webp', 1200, 800, 'Parcels from Indian stores arriving at the TwoRoutes address', `
${route('M180 560 C300 300 600 260 760 360', C.orange, 5)}
${shadow(250, 690, 130, 14)}${bag(170, 500, 160, 180, { fill: C.teal, handle: C.navy })}
${shadow(870, 690, 260, 20)}
<rect x="680" y="330" width="380" height="350" rx="16" fill="${C.navy}"/><path d="M660 350 L870 210 L1080 350Z" fill="${C.navy600}"/>
<rect x="800" y="480" width="140" height="200" rx="8" fill="${C.navy100}"/>${[0, 1, 2, 3].map((i) => `<rect x="802" y="${490 + i * 46}" width="136" height="6" fill="${C.navy}" opacity="0.25"/>`).join('')}
${pill(720, 370, 'TwoRoutes India', { size: 22, fill: C.orange, ink: C.navy })}
${box(560, 560, 130, 110)}${box(470, 610, 90, 70)}
${pin(760, 300, 1.2, C.teal)}`),
  light('services', 'services-card-consolidation.webp', 1200, 800, 'Three small parcels being combined into one larger box', `
${shadow(330, 640, 230, 18)}${shadow(870, 650, 230, 20)}
${box(150, 440, 160, 130)}${box(330, 470, 130, 100)}${box(200, 330, 140, 110)}${box(370, 560, 120, 80, { label: false })}
<path d="M540 440 H640" stroke="${C.teal}" stroke-width="10" stroke-linecap="round"/><path d="M630 405 L690 440 L630 475Z" fill="${C.teal}"/>
${box(700, 270, 340, 370)}
${badge(1010, 230, 85, { top: 'SAVE UP TO', big: '70%', rotate: 8 })}`),
  light('services', 'services-card-gifts.webp', 1200, 800, 'Gift box with ribbon and festive lights ready to ship abroad', `
<rect width="1200" height="800" fill="${C.navy}" opacity="0"/>
${lights(-10, 40, 1210, 40, 16, 40).replace(/#ffffff/g, C.navy)}
${shadow(600, 690, 330, 22)}
${gift(380, 430, 300, { body: C.teal, ribbon: C.orange })}
${gift(700, 532, 180, { body: C.orange, ribbon: C.navy })}
${box(220, 555, 150, 130)}
${diya(150, 700, 90)}${diya(1010, 700, 80)}
${sparkle(860, 300, 18, C.orange)}${sparkle(300, 260, 14, C.teal)}`),
  light('services', 'services-card-storage.webp', 1200, 800, 'Secure storage locker with labelled parcels and a 30-day calendar', `
${shadow(520, 720, 330, 22)}
${shelf(220, 170, 460, 540, 3)}
${calendar(740, 230, 240, '30', 'DAYS FREE')}
${check(980, 220, 40)}`),
];

const misc = [
  light('home', 'home-address-suite-card.webp', 1200, 900, 'Address card showing a TwoRoutes Indian warehouse address with a personal Suite ID', `
${shadow(600, 760, 380, 26)}
${card(200, 200, 800, 500, { r: 28 })}
<rect x="200" y="200" width="800" height="110" rx="28" fill="${C.navy}"/><rect x="200" y="270" width="800" height="40" fill="${C.navy}"/>
${text(250, 270, 'My Indian address', { size: 38, weight: 800, fill: '#fff' })}
${pin(920, 290, 1.3, C.orange)}
${text(250, 375, 'Your name · Suite TR10001', { size: 32, weight: 800, fill: C.navy })}
${text(250, 425, 'TwoRoutes Warehouse, Unit 4', { size: 28, weight: 400, fill: C.soft })}
${text(250, 468, 'Industrial Area, City, State 000000', { size: 28, weight: 400, fill: C.soft })}
${text(250, 511, 'India · +91 00000 00000', { size: 28, weight: 400, fill: C.soft })}
<rect x="250" y="565" width="300" height="80" rx="20" fill="${C.teal50}"/>${text(400, 597, 'SUITE ID', { size: 18, weight: 800, fill: C.teal700, anchor: 'middle', ls: 3 })}${text(400, 632, 'TR10001', { size: 30, weight: 900, fill: C.navy, anchor: 'middle' })}
<rect x="600" y="565" width="340" height="80" rx="20" fill="${C.orange}"/>${text(770, 616, 'Copy address', { size: 28, weight: 800, fill: C.navy, anchor: 'middle' })}
${box(980, 620, 150, 130)}${box(80, 650, 120, 100)}`),
  {
    folder: 'about',
    name: 'about-story-india-to-world.webp',
    w: 1600,
    h: 1000,
    alt: 'Illustrated route from India to cities around the world',
    svg: `${darkBg(1600, 1000, { glowX: 800, glowY: 500 })}
${globe(800, 520, 330, { fill: '#123a66', line: '#5fb7ad', land: '#1d4f7c' })}
${route('M880 560 C1000 300 1200 220 1340 260', C.orange, 5)}${route('M880 560 C700 300 450 230 280 280', C.orange, 5)}
${route('M880 560 C1100 600 1250 700 1380 760', '#ffd166', 4)}${route('M880 560 C650 700 450 760 250 740', '#ffd166', 4)}
${pin(880, 560, 1.5, C.orange)}
${[[1340, 260], [280, 280], [1380, 760], [250, 740]].map(([x, y]) => pin(x, y, 1.1, C.teal100, C.navy)).join('')}
${plane(1150, 330, 1.2, -25)}${plane(470, 300, 1.1, 200)}
${box(700, 820, 130, 110)}${box(850, 850, 100, 80)}
${sparkle(1450, 150, 16)}${sparkle(160, 160, 12, '#fff')}${sparkle(1250, 900, 12)}`,
  },
  light('contact', 'contact-hero-support.webp', 1600, 900, 'Support agent with chat, email and WhatsApp message bubbles', `
${shadow(800, 800, 300, 24)}
<circle cx="800" cy="390" r="130" fill="${C.orange100}"/>
<rect x="778" y="420" width="44" height="110" rx="18" fill="#c68a5c"/><path d="M600 790 C600 430 1000 430 1000 790Z" fill="${C.teal}"/><path d="M772 522 L800 566 L828 522Z" fill="#c68a5c"/>
<circle cx="800" cy="375" r="72" fill="#c68a5c"/>
<path d="M728 370 C722 290 878 290 872 370 C860 330 820 318 790 330 C770 338 745 345 728 370Z" fill="${C.navy900}"/>
<circle cx="775" cy="385" r="6" fill="${C.navy900}"/><circle cx="825" cy="385" r="6" fill="${C.navy900}"/>
<path d="M780 412 Q800 428 820 412" fill="none" stroke="${C.navy900}" stroke-width="5" stroke-linecap="round"/>
<path d="M705 370 C705 260 895 260 895 370" fill="none" stroke="${C.navy}" stroke-width="14"/><rect x="690" y="355" width="30" height="55" rx="12" fill="${C.teal}"/><rect x="880" y="355" width="30" height="55" rx="12" fill="${C.teal}"/>
<path d="M890 405 C890 450 850 460 815 460" fill="none" stroke="${C.navy}" stroke-width="6"/>
${bubble(250, 200, 300, 110, { fill: '#fff' })}${bubble(1060, 170, 300, 110, { fill: '#25a366', tail: 'right', line: '#bfe9d2' })}
${bubble(1100, 420, 260, 100, { fill: C.navy, tail: 'right', line: C.navy600 })}
<g>${card(230, 450, 260, 170, { r: 14 })}<path d="M230 465 L360 560 L490 465" fill="none" stroke="${C.orange}" stroke-width="8" stroke-linejoin="round"/></g>
${sparkle(600, 150, 16, C.orange)}`),
  light('rates', 'rates-hero-calculator.webp', 1600, 900, 'Shipping calculator with a parcel, scale and price in rupees and dollars', `
${shadow(800, 810, 420, 26)}
${card(560, 120, 480, 660, { r: 26 })}
${text(600, 190, 'Shipping calculator', { size: 30, weight: 800, fill: C.navy })}
${['To: United Kingdom', 'Weight: 2.5 kg', '40 × 30 × 20 cm'].map((t, i) => `<rect x="600" y="${220 + i * 86}" width="400" height="66" rx="14" fill="${C.surface}" stroke="${C.navy100}" stroke-width="2"/>${text(625, 263 + i * 86, t, { size: 24, weight: 600, fill: C.ink })}`).join('')}
<rect x="600" y="490" width="400" height="140" rx="18" fill="${C.teal50}"/>
${text(625, 535, 'Express · 4–6 days', { size: 22, weight: 600, fill: C.teal700 })}${text(625, 600, '₹ 4,850', { size: 52, weight: 900, fill: C.navy })}
<rect x="600" y="660" width="400" height="76" rx="16" fill="${C.orange}"/>${text(800, 709, 'Get started', { size: 26, weight: 800, fill: C.navy, anchor: 'middle' })}
${scale(150, 640, 320, '2.5 kg')}${box(200, 450, 220, 190)}
${coin(1220, 330, 90, '₹')}${coin(1330, 540, 78, '$', { fill: C.teal100, edge: '#8fd3c9' })}
${sparkle(1450, 200, 16, C.orange)}`),
  {
    folder: 'ship-to',
    name: 'ship-to-cover-world-desktop.webp',
    w: 1920,
    h: 640,
    alt: 'World map with delivery routes from India to other countries',
    svg: `${darkBg(1920, 640, { glowX: 960, glowY: 320 })}
${globe(960, 360, 260, { fill: '#123a66', line: '#5fb7ad', land: '#1d4f7c' })}
${route('M1040 400 C1200 150 1500 100 1700 180', C.orange, 5)}${route('M1040 400 C860 120 500 90 230 170', C.orange, 5)}
${route('M1040 400 C1300 450 1550 520 1760 500', '#ffd166', 4)}${route('M1040 400 C800 520 450 560 180 480', '#ffd166', 4)}
${pin(1040, 400, 1.4, C.orange)}${[[1700, 180], [230, 170], [1760, 500], [180, 480]].map(([x, y]) => pin(x, y, 1, C.teal100, C.navy)).join('')}
${plane(1460, 128, 1.1, -10)}${plane(560, 112, 1, 190)}`,
  },
  {
    folder: 'ship-to',
    name: 'ship-to-cover-world-mobile.webp',
    w: 800,
    h: 1000,
    alt: 'Globe with delivery routes from India to other countries',
    svg: `${darkBg(800, 1000, { glowX: 400, glowY: 450 })}
${globe(400, 480, 250, { fill: '#123a66', line: '#5fb7ad', land: '#1d4f7c' })}
${route('M460 520 C560 260 650 200 720 200', C.orange, 5)}${route('M460 520 C300 260 150 220 80 240', C.orange, 5)}
${route('M460 520 C600 650 660 760 710 820', '#ffd166', 4)}${route('M460 520 C320 700 200 780 100 800', '#ffd166', 4)}
${pin(460, 520, 1.3, C.orange)}${[[720, 200], [80, 240], [710, 820], [100, 800]].map(([x, y]) => pin(x, y, 0.9, C.teal100, C.navy)).join('')}
${plane(610, 250, 1, -20)}`,
  },
];

// ------------------------------------------------------------------ blog covers (1200×630)
function blogCover(slug, alt, lines, art, chip) {
  const head = lines.map((l, i) => text(80, 250 + i * 72, l, { size: 60, weight: 900, fill: '#fff' })).join('');
  return {
    folder: 'blog',
    name: `blog-cover-${slug}.webp`,
    w: 1200,
    h: 630,
    alt,
    svg: `${darkBg(1200, 630, { glowX: 900, glowY: 320 })}
${pill(80, 120, chip, { size: 22, fill: C.orange, ink: C.navy })}
${head}
${text(80, 560, 'TwoRoutes guides', { size: 24, weight: 600, fill: C.teal100 })}
${g(art, { x: 900, y: 330 })}`,
  };
}

const blog = [
  blogCover('ship-india-to-usa', 'Plane flying on a route between pins labelled India and USA with a parcel', ['India to USA', 'shipping guide'], `
${route('M-200 120 C-120 -150 120 -150 200 0', C.orange, 5)}
${pin(-200, 130, 1.3, C.orange)}${pill(-260, 145, 'India', { size: 20, fill: '#fff', ink: C.navy })}
${pin(200, 10, 1.3, C.teal100, C.navy)}${pill(150, 25, 'USA', { size: 20, fill: '#fff', ink: C.navy })}
${plane(0, -105, 1.2, 5)}${box(-70, 110, 150, 130)}`, 'Country guide'),
  blogCover('volumetric-weight', 'Parcel with length, width and height arrows and the volumetric weight formula', ['Volumetric weight', 'explained'], `
${box(-150, -120, 260, 240)}
<path d="M-160 150 H120" stroke="#ffd166" stroke-width="5"/><path d="M-160 140 v20 M120 140 v20" stroke="#ffd166" stroke-width="5"/>
<path d="M150 -110 V120" stroke="#ffd166" stroke-width="5"/><path d="M140 -110 h20 M140 120 h20" stroke="#ffd166" stroke-width="5"/>
${text(-20, 200, 'L × W × H ÷ 5000', { size: 32, weight: 800, fill: '#fff', anchor: 'middle' })}`, 'Saving money'),
  blogCover('diwali-gifts-abroad', 'Diwali gift box and glowing diyas under festive lights', ['Diwali gifts', 'to family abroad'], `
${gift(-130, -110, 220, { body: C.teal, ribbon: C.orange })}
${diya(-170, 170, 90)}${diya(150, 170, 80)}
${sparkle(160, -150, 18)}${sparkle(-200, -150, 12, '#fff')}`, 'Festivals & gifts'),
  blogCover('ayurveda-food-rules', 'Packaged snack, spice jar, herbal leaf and medicine bottle with a checklist', ['Food, Ayurveda', '& medicines'], `
<rect x="-210" y="-60" width="130" height="190" rx="18" fill="${C.orange}"/><rect x="-200" y="-90" width="110" height="40" rx="10" fill="${C.navy600}"/><rect x="-195" y="0" width="100" height="60" rx="8" fill="#fff"/>
<rect x="-50" y="-20" width="110" height="150" rx="20" fill="${C.teal}"/><rect x="-40" y="-60" width="90" height="45" rx="10" fill="#fff"/><rect x="-40" y="30" width="90" height="40" rx="6" fill="${C.teal100}"/>
<path d="M100 120 C100 20 180 -60 240 -80 C240 20 190 100 100 120Z" fill="#5fb7ad"/><path d="M100 120 C150 40 190 0 230 -60" stroke="${C.navy}" stroke-width="4" fill="none"/>
${check(160, -150, 40)}`, 'Customs & rules'),
  blogCover('indian-stores-abroad', 'Shopping bag and online store window with a delivery pin abroad', ['Shop Indian stores', 'from anywhere'], `
${card(-220, -150, 340, 240, { r: 16 })}<rect x="-220" y="-150" width="340" height="44" rx="16" fill="${C.navy600}"/>
<rect x="-195" y="-85" width="90" height="80" rx="8" fill="${C.teal50}"/><rect x="-95" y="-85" width="90" height="80" rx="8" fill="${C.orange50}"/><rect x="5" y="-85" width="90" height="80" rx="8" fill="${C.navy50}"/>
<rect x="-195" y="10" width="200" height="14" rx="7" fill="${C.navy100}"/><rect x="-195" y="38" width="120" height="14" rx="7" fill="${C.teal}"/>
${bag(70, 20, 150, 170, { fill: C.orange, handle: '#fff' })}${pin(210, -60, 1.2, C.teal100, C.navy)}`, 'Shopping tips'),
  blogCover('customs-duty-guide', 'Customs form with an approval stamp and rupee and dollar coins', ['Customs duty', 'made simple'], `
${card(-200, -170, 260, 330, { r: 14 })}
${[0, 1, 2, 3, 4].map((i) => `<rect x="-170" y="${-130 + i * 44}" width="${i % 2 ? 140 : 200}" height="14" rx="7" fill="${C.navy100}"/>`).join('')}
<g transform="rotate(-14 10 110)"><rect x="-80" y="80" width="180" height="70" rx="10" fill="none" stroke="${C.teal}" stroke-width="7"/>${text(10, 128, 'CLEARED', { size: 30, weight: 900, fill: C.teal, anchor: 'middle' })}</g>
${coin(160, -60, 70, '₹')}${coin(190, 110, 58, '$', { fill: C.teal100, edge: '#8fd3c9' })}`, 'Customs & rules'),
];

export const SCENES = [...banners, ...howItWorks, ...services, ...misc, ...blog];
