// Festival theme art: code/assets/sources/themes/*.svg (hand-edited, commented)
//   → code/assets/media/themes/*.svg   (minified; seeded into the media library, folder "themes")
//   → apps/web/public/themes/*.svg     (served by the website as CSS backgrounds)
//   → apps/admin/public/themes/*.svg   (admin theme picker thumbnails, see ThemeArt.tsx)
//   → code/assets/media/manifest.json  (adds/updates the "themes" entries, keeps every other entry)
// Usage (from code/): node apps/web/scripts/sync-theme-art.mjs [--check]
//   --check: exit 1 if media/public copies are missing or out of date (no writes).
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../../..');
const SOURCES = resolve(ROOT, 'assets/sources/themes');
const MEDIA = resolve(ROOT, 'assets/media/themes');
const PUBLIC = resolve(ROOT, 'apps/web/public/themes');
const ADMIN = resolve(ROOT, 'apps/admin/public/themes');
const MANIFEST = resolve(ROOT, 'assets/media/manifest.json');
const check = process.argv.includes('--check');

/** Alt text for the media library (the website itself shows these as aria-hidden decoration). */
const ALT = {
  'themes-christmas-santa-hat.svg': 'Red velvet Santa hat with white fur trim (Christmas logo decoration)',
  'themes-christmas-holly.svg': 'Glossy holly sprig with spiked green leaves and red berries (Christmas accent)',
  'themes-winter-snowflake.svg': 'Six-armed ice-blue snowflake crystal (Winter and Christmas accent)',
  'themes-winter-snowdrift.svg': 'Soft white snow edge that repeats along the footer (Winter and Christmas)',
  'themes-diwali-diya.svg': 'Clay diya with an oil pool and a glowing flame (Diwali accent)',
  'themes-holi-colour-dots.svg':
    'Small puffs of pink, yellow, teal and blue Holi powder (Holi logo decoration)',
  'themes-holi-splash.svg': 'Billowing clouds of Holi colour powder with flying specks (Holi accent)',
  'themes-holi-band.svg': 'Row of colourful Holi powder puffs that repeats along the footer',
  'themes-rakhi-flower.svg': 'Layered marigold with a red centre and gold bead (Raksha Bandhan accent)',
  'themes-rakhi-thread.svg': 'Twisted red and gold silk cord that repeats along an edge (Raksha Bandhan)',
  'themes-rakhi-rakhi.svg':
    'Rakhi with a marigold medallion, pearls and gold bead on a twisted silk cord (Raksha Bandhan)',
  'themes-halloween-pumpkin.svg': 'Ribbed orange pumpkin with a woody stem and a leaf (Halloween accent)',
  'themes-halloween-bat.svg': 'Dark bat with wings spread and a soft lavender rim light (Halloween accent)',
};

const minify = (svg) =>
  svg
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/>\s+</g, '><')
    .replace(/\s{2,}/g, ' ')
    .trim() + '\n';

const files = readdirSync(SOURCES)
  .filter((f) => /^themes-[a-z0-9-]+\.svg$/.test(f))
  .sort();
if (files.length === 0) throw new Error(`No theme sources in ${SOURCES}`);
let stale = 0;
const entries = [];
for (const name of files) {
  const src = readFileSync(resolve(SOURCES, name), 'utf8');
  const out = minify(src);
  const vb = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(src);
  if (!vb) throw new Error(`${name}: missing viewBox`);
  if (!ALT[name]) throw new Error(`${name}: add alt text to ALT in sync-theme-art.mjs`);
  entries.push({ folder: 'themes', name, alt: ALT[name], width: Number(vb[1]), height: Number(vb[2]) });
  for (const dir of [MEDIA, PUBLIC, ADMIN]) {
    const target = resolve(dir, name);
    const same = existsSync(target) && readFileSync(target, 'utf8') === out;
    if (same) continue;
    stale++;
    if (check) console.error(`out of date: ${target}`);
    else {
      mkdirSync(dir, { recursive: true });
      writeFileSync(target, out);
    }
  }
}

const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
const others = manifest.filter((m) => m.folder !== 'themes');
const next = [...others, ...entries];
const manifestOut = `${JSON.stringify(next, null, 2)}\n`;
if (readFileSync(MANIFEST, 'utf8') !== manifestOut) {
  stale++;
  if (check) console.error('out of date: manifest.json themes entries');
  else writeFileSync(MANIFEST, manifestOut);
}
if (check && stale > 0) process.exit(1);
console.warn(
  `${files.length} theme files ${check ? 'checked' : 'synced'}${stale ? ` (${stale} updated)` : ''}`,
);
