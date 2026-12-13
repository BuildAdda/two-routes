// Writes the editable artwork sources to code/assets/sources/<folder>/:
//   *.svg   vector files (logo, favicon, store icons) — copied as-is to media/
//   *.html  one self-contained SVG composition per raster image, rendered by render.mjs
// Each HTML file carries its output size and alt text in <meta> tags, so it can be
// re-rendered alone or imported into Figma (open the HTML / copy the inline <svg>).
// Usage (from code/): node assets/tools/generate-sources.mjs && node assets/tools/render.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SCENES } from './art/scenes.mjs';
import { PHOTO_SCENES, photoBadge } from './art/photos.mjs';
import { vectors } from './art/vectors.mjs';
import { C, darkBg, text, g, box, globe, route, plane, pin, sparkle, pill } from './art/lib.mjs';

const SOURCES = resolve(import.meta.dirname, '../sources');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

const { list: vectorList, logoPrimary } = vectors();

// OG default (needs the outlined logo, so it is built here).
const lightLogo = vectorList.find((v) => v.name === 'brand-logo-light.svg');
const ogScene = {
  folder: 'brand',
  name: 'brand-og-default.png',
  w: 1200,
  h: 630,
  alt: 'TwoRoutes — Shop from India, ship worldwide',
  svg: `${darkBg(1200, 630, { glowX: 930, glowY: 330 })}
${g(lightLogo.svg.replace(/<\/?svg[^>]*>/g, '').replace(/<title>.*?<\/title>/, ''), { x: 80, y: 90, s: 1.6 })}
${text(80, 300, 'Shop from India.', { size: 64, weight: 900, fill: '#fff' })}
${text(80, 378, 'Ship worldwide.', { size: 64, weight: 900, fill: C.orange })}
${text(80, 450, 'Free Indian address · 30 days free storage · Pay in ₹ or $', { size: 24, weight: 600, fill: C.navy100 })}
${pill(80, 500, 'Sign up free', { size: 24, fill: C.teal, ink: '#fff' })}
${g(`${globe(0, 0, 150, { fill: '#123a66', line: '#5fb7ad', land: '#1d4f7c' })}${route('M-60 40 C-20 -160 120 -180 190 -90', C.orange, 4)}${plane(170, -110, 0.9, 40)}${pin(-60, 40, 1, C.orange)}${box(-40, 110, 120, 100)}${sparkle(150, 120, 12)}`, { x: 930, y: 300 })}`,
};
void logoPrimary;

// Photo scenes replace the illustrated scene with the same output name.
const photoNames = new Set(PHOTO_SCENES.map((p) => p.name));
const scenes = [...SCENES.filter((s) => !photoNames.has(s.name)), ogScene];

const fontFace = [400, 600, 800, 900].map((w) => `@font-face{font-family:Inter;font-weight:${w};src:url(../fonts/inter-${w}.ttf) format("truetype")}`).join('');

function html(s) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="render-size" content="${s.w}x${s.h}">
<meta name="render-output" content="${s.name}">
<meta name="alt" content="${esc(s.alt)}">
<title>${s.name}</title>
<style>${fontFace}html,body{margin:0;padding:0;width:${s.w}px;height:${s.h}px;overflow:hidden;background:${C.navy}}svg{display:block}</style>
</head><body>
<svg xmlns="http://www.w3.org/2000/svg" width="${s.w}" height="${s.h}" viewBox="0 0 ${s.w} ${s.h}">${s.svg}</svg>
</body></html>
`;
}

/** Photo composition: cropped photo + light navy wash + optional fades and sticker, rendered by Chrome. */
function photoHtml(s) {
  const fades = [
    s.fadeBottom ? '<div style="position:absolute;inset:0;background:linear-gradient(0deg,#ffffff 0%,#ffffff00 22%)"></div>' : '',
  ].join('');
  const tint = s.tint ?? 0;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="render-size" content="${s.w}x${s.h}">
<meta name="render-output" content="${s.name}">
<meta name="alt" content="${esc(s.alt)}">
<title>${s.name}</title>
<style>${fontFace}html,body{margin:0;padding:0;width:${s.w}px;height:${s.h}px;overflow:hidden;background:#ffffff}
.wrap{position:absolute;inset:0}
.ph{display:block;width:100%;height:100%;object-fit:cover;object-position:${s.pos};${s.flip ? 'transform:scaleX(-1);' : ''}filter:saturate(1.08) contrast(1.03)}
svg{position:absolute;inset:0;display:block}
${/* Desktop banners (Minimalism): the website writes dark text over the left half, so the photo fills only the right 65% and fades into white. */ ''}
.left .wrap{left:35%;-webkit-mask-image:linear-gradient(90deg,transparent 0%,#000 30%);mask-image:linear-gradient(90deg,transparent 0%,#000 30%)}
.left{background:linear-gradient(90deg,#ffffff 0%,#f6f6f7 100%)}</style>
</head><body class="${s.fadeLeft ? 'left' : ''}">
<div class="wrap"><img class="ph" src="../photos/${s.photo}" alt="">
<div style="position:absolute;inset:0;background:${C.navy};opacity:${tint}"></div></div>${fades}
<svg xmlns="http://www.w3.org/2000/svg" width="${s.w}" height="${s.h}" viewBox="0 0 ${s.w} ${s.h}">${photoBadge(s.badge)}</svg>
</body></html>
`;
}

let n = 0;
for (const s of PHOTO_SCENES) {
  mkdirSync(resolve(SOURCES, s.folder), { recursive: true });
  writeFileSync(resolve(SOURCES, s.folder, s.name.replace(/.(webp|png|jpg)$/, '.html')), photoHtml(s), 'utf8');
  n++;
}
for (const s of scenes) {
  mkdirSync(resolve(SOURCES, s.folder), { recursive: true });
  writeFileSync(resolve(SOURCES, s.folder, s.name.replace(/\.(webp|png|jpg)$/, '.html')), html(s), 'utf8');
  n++;
}
for (const v of vectorList) {
  mkdirSync(resolve(SOURCES, v.folder), { recursive: true });
  // alt + size travel in a comment so render.mjs can build the manifest.
  writeFileSync(resolve(SOURCES, v.folder, v.name), `<!-- alt: ${v.alt} | size: ${v.w}x${v.h} -->\n${v.svg}\n`, 'utf8');
  n++;
}
console.log(`wrote ${n} source files to assets/sources/`);
