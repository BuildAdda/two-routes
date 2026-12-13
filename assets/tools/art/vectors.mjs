// Vector artwork: logo (text outlined from Inter via opentype.js), favicon and
// generic store-category icons. Returns [{ folder, name, alt, w, h, svg }].
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { C } from './lib.mjs';

const require = createRequire(resolve(import.meta.dirname, '../renderer/package.json'));
const opentype = require('opentype.js');

const FONT = resolve(import.meta.dirname, '../../sources/fonts/inter-800.ttf');

function outline(str, x, baseline, size) {
  // Glyph by glyph (opentype.js cannot run Inter's ccmp lookups); kerning applied manually.
  const buf = readFileSync(FONT);
  const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const scale = size / font.unitsPerEm;
  let cx = x;
  let d = '';
  let prev = null;
  for (const ch of str) {
    const glyph = font.charToGlyph(ch);
    if (prev) cx += font.getKerningValue(prev, glyph) * scale;
    d += glyph.getPath(cx, baseline, size).toPathData(2);
    cx += glyph.advanceWidth * scale;
    prev = glyph;
  }
  return { d, width: cx - x };
}

/** Logo mark in a 48×48 box: two routes leaving one origin. */
function mark({ bg = C.navy, a = C.teal, b = C.orange, origin = '#ffffff' } = {}) {
  return `<rect width="48" height="48" rx="12" fill="${bg}"/>
<path d="M12 36 C12 22 20 13 35 12" fill="none" stroke="${a}" stroke-width="4.5" stroke-linecap="round"/>
<path d="M12 36 C24 36 33 31 36 23" fill="none" stroke="${b}" stroke-width="4.5" stroke-linecap="round"/>
<circle cx="35.5" cy="12" r="3.6" fill="${a}"/><circle cx="36.2" cy="22.6" r="3.6" fill="${b}"/>
<circle cx="12" cy="36" r="4.6" fill="${origin}"/>`;
}

function logo(light) {
  const two = outline('Two', 58, 34.5, 29);
  const routes = outline('Routes', 58 + two.width, 34.5, 29);
  const w = Math.ceil(58 + two.width + routes.width + 2);
  const m = light ? mark({ bg: '#ffffff', a: C.teal, b: C.orange, origin: C.navy }) : mark();
  return {
    w,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="48" viewBox="0 0 ${w} 48" role="img"><title>TwoRoutes</title>${m}
<path d="${two.d}" fill="${light ? '#ffffff' : C.navy}"/><path d="${routes.d}" fill="${light ? '#5fd3c4' : C.teal}"/></svg>`,
  };
}

const icon = (title, inner) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96" role="img"><title>${title}</title><rect width="96" height="96" rx="22" fill="${C.teal50}"/>${inner}</svg>`;

const ICONS = {
  fashion: ['Fashion', `<path d="M34 22 L42 18 Q48 24 54 18 L62 22 L76 34 L68 44 L62 39 V76 H34 V39 L28 44 L20 34Z" fill="${C.teal}"/><path d="M42 18 Q48 30 54 18" fill="none" stroke="${C.navy}" stroke-width="3"/><circle cx="48" cy="46" r="2.5" fill="${C.orange}"/><circle cx="48" cy="56" r="2.5" fill="${C.orange}"/>`],
  beauty: ['Beauty', `<rect x="24" y="44" width="20" height="34" rx="4" fill="${C.navy}"/><path d="M27 44 V28 L41 22 V44Z" fill="${C.orange}"/><rect x="52" y="36" width="22" height="42" rx="7" fill="${C.teal}"/><rect x="57" y="26" width="12" height="11" rx="3" fill="${C.navy}"/><rect x="56" y="50" width="14" height="10" rx="2" fill="#fff"/>`],
  electronics: ['Electronics', `<path d="M24 56 V48 a24 24 0 0 1 48 0 V56" fill="none" stroke="${C.navy}" stroke-width="6" stroke-linecap="round"/><rect x="18" y="52" width="16" height="24" rx="6" fill="${C.teal}"/><rect x="62" y="52" width="16" height="24" rx="6" fill="${C.teal}"/><circle cx="48" cy="66" r="4" fill="${C.orange}"/>`],
  books: ['Books', `<path d="M48 30 C40 24 28 24 18 27 V72 C28 69 40 69 48 75Z" fill="${C.teal}"/><path d="M48 30 C56 24 68 24 78 27 V72 C68 69 56 69 48 75Z" fill="${C.navy}"/><path d="M24 38 C30 36 36 36 42 38 M24 47 C30 45 36 45 42 47 M54 38 C60 36 66 36 72 38" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round"/>`],
  ayurveda: ['Ayurveda and wellness', `<path d="M22 56 H74 L68 74 Q66 78 62 78 H34 Q30 78 28 74Z" fill="${C.navy}"/><path d="M60 54 L72 30" stroke="${C.orange}" stroke-width="6" stroke-linecap="round"/><path d="M36 52 C30 38 36 24 50 20 C54 34 48 46 36 52Z" fill="${C.teal}"/><path d="M36 52 C40 40 44 32 50 22" stroke="#fff" stroke-width="2" fill="none"/>`],
  food: ['Food and snacks', `<path d="M18 50 H78 C78 66 66 78 48 78 C30 78 18 66 18 50Z" fill="${C.teal}"/><rect x="14" y="46" width="68" height="7" rx="3.5" fill="${C.navy}"/><path d="M38 40 C34 34 42 30 38 22 M50 40 C46 34 54 30 50 22 M62 40 C58 34 66 30 62 22" stroke="${C.orange}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`],
  marketplace: ['Marketplace', `<path d="M16 24 H26 L34 62 H70 L78 34 H30" fill="none" stroke="${C.navy}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/><rect x="36" y="38" width="12" height="16" rx="2" fill="${C.teal}"/><rect x="52" y="34" width="14" height="20" rx="2" fill="${C.orange}"/><circle cx="38" cy="72" r="5" fill="${C.navy}"/><circle cx="66" cy="72" r="5" fill="${C.navy}"/>`],
  jewellery: ['Jewellery', `<circle cx="48" cy="56" r="20" fill="none" stroke="${C.orange}" stroke-width="7"/><path d="M38 30 L44 22 H52 L58 30 L48 40Z" fill="${C.teal}"/><path d="M38 30 H58" stroke="#fff" stroke-width="2"/>`],
  home: ['Home and decor', `<path d="M36 20 H60 L68 44 H28Z" fill="${C.orange}"/><rect x="45" y="44" width="6" height="22" fill="${C.navy}"/><rect x="32" y="66" width="32" height="8" rx="4" fill="${C.teal}"/>`],
};

export function vectors() {
  const primary = logo(false);
  const light = logo(true);
  const out = [
    { folder: 'brand', name: 'brand-logo-primary.svg', alt: 'TwoRoutes logo', w: primary.w, h: 48, svg: primary.svg },
    { folder: 'brand', name: 'brand-logo-light.svg', alt: 'TwoRoutes logo in white for dark backgrounds', w: light.w, h: 48, svg: light.svg },
    { folder: 'brand', name: 'brand-favicon.svg', alt: 'TwoRoutes app icon', w: 48, h: 48, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48"><title>TwoRoutes</title>${mark()}</svg>` },
  ];
  for (const [key, [title, inner]] of Object.entries(ICONS))
    out.push({ folder: 'stores', name: `stores-logo-generic-${key}.svg`, alt: `${title} store category icon`, w: 96, h: 96, svg: icon(`${title} stores`, inner) });
  return { list: out, mark, outline, logoPrimary: primary };
}
