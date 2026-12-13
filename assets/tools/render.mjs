// Renders every source in code/assets/sources/<folder>/ into code/assets/media/<folder>/
// and rewrites code/assets/media/manifest.json.
//   *.html → headless Chrome screenshot → WebP (or PNG when the output name ends in .png) via sharp
//   *.svg  → copied (alt/size comment stripped); brand-favicon.svg also produces brand-favicon.ico
// One-time setup:  npm install --prefix assets/tools/renderer
// Usage (from code/):  node assets/tools/render.mjs [filter]     e.g. node assets/tools/render.mjs banners
// Env: CHROME_PATH to override the Chrome location.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(resolve(import.meta.dirname, 'renderer/package.json'));
let sharp;
try {
  sharp = require('sharp');
} catch (err) {
  console.error('sharp is not installed — run: npm install --prefix assets/tools/renderer', err.message);
  process.exit(1);
}

const ROOT = resolve(import.meta.dirname, '..');
const SOURCES = join(ROOT, 'sources');
const MEDIA = join(ROOT, 'media');
const MAX_BYTES = 250 * 1024;
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const filter = process.argv[2] ?? '';
const tmp = join(tmpdir(), `tworoutes-render-${process.pid}`);
mkdirSync(tmp, { recursive: true });

const meta = (htmlText, name) => htmlText.match(new RegExp(`<meta name="${name}" content="([^"]*)"`))?.[1];
const unesc = (s) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&amp;/g, '&');

async function encode(png, out, w, h) {
  if (out.endsWith('.png')) {
    const buf = await sharp(png).resize(w, h).png({ compressionLevel: 9, palette: true, quality: 90 }).toBuffer();
    writeFileSync(out, buf);
    return buf.length;
  }
  let q = 84;
  let buf;
  do {
    buf = await sharp(png).resize(w, h).webp({ quality: q, effort: 6 }).toBuffer();
    q -= 6;
  } while (buf.length > MAX_BYTES && q > 40);
  writeFileSync(out, buf);
  return buf.length;
}

/** Minimal ICO writer (PNG-compressed entries, supported by all modern browsers). */
async function writeIco(svgPath, out) {
  const sizes = [16, 32, 48];
  const pngs = await Promise.all(sizes.map((s) => sharp(readFileSync(svgPath), { density: 384 }).resize(s, s).png().toBuffer()));
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  sizes.forEach((s, i) => {
    const e = 6 + i * 16;
    header.writeUInt8(s, e);
    header.writeUInt8(s, e + 1);
    header.writeUInt16LE(1, e + 4);
    header.writeUInt16LE(32, e + 6);
    header.writeUInt32LE(pngs[i].length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += pngs[i].length;
  });
  const buf = Buffer.concat([header, ...pngs]);
  writeFileSync(out, buf);
  return buf.length;
}

const manifest = [];
const manifestPath = join(MEDIA, 'manifest.json');
const previous = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : [];
let failures = 0;

for (const folder of readdirSync(SOURCES).filter((f) => f !== 'fonts' && f !== 'photos' && statSync(join(SOURCES, f)).isDirectory())) {
  mkdirSync(join(MEDIA, folder), { recursive: true });
  for (const file of readdirSync(join(SOURCES, folder)).sort()) {
    const src = join(SOURCES, folder, file);
    try {
      if (file.endsWith('.svg')) {
        const raw = readFileSync(src, 'utf8');
        const info = raw.match(/<!-- alt: (.*?) \| size: (\d+)x(\d+) -->/);
        const svg = raw.replace(/<!--[\s\S]*?-->\s*/g, '');
        // Without the "alt | size" comment (e.g. theme art) fall back to the previous manifest, then to <title> + width/height.
        const prev = previous.find((p) => p.folder === folder && p.name === file);
        const attr = (n) => Number(svg.match(new RegExp(`<svg[^>]*\\s${n}="([\\d.]+)"`))?.[1] ?? 0);
        const entry = {
          folder,
          name: file,
          alt: info?.[1] ?? (prev?.alt && prev.alt !== file ? prev.alt : undefined) ?? svg.match(/<title>([^<]*)<\/title>/)?.[1] ?? file,
          width: Number(info?.[2] ?? 0) || prev?.width || attr('width'),
          height: Number(info?.[3] ?? 0) || prev?.height || attr('height'),
        };
        if (!filter || src.includes(filter)) {
          writeFileSync(join(MEDIA, folder, file), svg, 'utf8');
          if (file === 'brand-favicon.svg') {
            const size = await writeIco(join(MEDIA, folder, file), join(MEDIA, folder, 'brand-favicon.ico'));
            console.log(`  ${folder}/brand-favicon.ico ${(size / 1024).toFixed(1)} KB`);
          }
        }
        manifest.push(entry);
        if (file === 'brand-favicon.svg') manifest.push({ folder, name: 'brand-favicon.ico', alt: 'TwoRoutes favicon', width: 48, height: 48 });
        continue;
      }
      if (!file.endsWith('.html')) continue;
      const htmlText = readFileSync(src, 'utf8');
      const [w, h] = (meta(htmlText, 'render-size') ?? '').split('x').map(Number);
      const output = meta(htmlText, 'render-output');
      const alt = unesc(meta(htmlText, 'alt') ?? '');
      if (!w || !h || !output) throw new Error('missing render-size / render-output meta');
      manifest.push({ folder, name: output, alt, width: w, height: h });
      if (filter && !src.includes(filter)) continue;
      const png = join(tmp, `${output}.png`);
      execFileSync(CHROME, [
        '--headless=new',
        '--disable-gpu',
        '--hide-scrollbars',
        '--allow-file-access-from-files',
        '--force-device-scale-factor=1',
        '--virtual-time-budget=4000',
        `--window-size=${w},${h}`,
        `--screenshot=${png}`,
        pathToFileURL(src).href,
      ], { stdio: 'ignore' });
      const size = await encode(png, join(MEDIA, folder, output), w, h);
      console.log(`  ${folder}/${output} ${w}×${h} ${(size / 1024).toFixed(1)} KB${size > MAX_BYTES ? '  ⚠ over 250 KB' : ''}`);
    } catch (err) {
      failures++;
      console.error(`✗ ${folder}/${file}: ${err.message}`);
    }
  }
}

// When rendering a subset keep entries we did not touch.
const merged = filter ? [...manifest, ...previous.filter((p) => !manifest.some((m) => m.folder === p.folder && m.name === p.name))] : manifest;
merged.sort((a, b) => (a.folder + a.name).localeCompare(b.folder + b.name));
writeFileSync(manifestPath, `${JSON.stringify(merged, null, 2)}\n`, 'utf8');
rmSync(tmp, { recursive: true, force: true });
console.log(`manifest.json: ${merged.length} files${failures ? `, ${failures} failed` : ''}`);
process.exit(failures ? 1 : 0);
