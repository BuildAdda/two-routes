# TwoRoutes assets

Original artwork and seed content for the storefront. No third-party logos or trademarks are used anywhere.

```
assets/
  media/<folder>/<file>        final files uploaded by the API seed (Drive or local provider)
  media/manifest.json          [{ folder, name, alt, width, height }] — alt text used for MediaAsset rows
  sources/<folder>/*.html      editable source of every raster image (one inline <svg> per file)
  sources/<folder>/*.svg       vector files (logo, favicon, store icons) — copied as-is
  sources/fonts/               Inter (SIL Open Font License, see OFL.txt) used by the sources
  tools/art/                   illustration kit (lib.mjs), scenes (scenes.mjs), vectors (vectors.mjs)
  tools/generate-sources.mjs   writes sources/ from tools/art
  tools/render.mjs             renders sources/ → media/ and rewrites manifest.json
  tools/content/               JS source of pages.json (pages + policies) and blog.json
  tools/validate-content.ts    validates all seed JSON + media with the shared zod schemas
  tools/renderer/              throwaway npm folder for sharp + opentype.js (NOT a workspace)
```

Seed content lives in `apps/api/src/seed/content/` (`pages.json`, `navigation.json`, `branding.json`, `faqs.json`, `stores.json`, `blog.json`, `banners.json`). Images inside it are referenced as `media:<folder>/<file>`; the seed swaps that for the real public URL.

## Naming convention

- Folders = `MEDIA_FOLDERS` in `packages/shared/src/storefront.ts` (`brand`, `home`, `how-it-works`, `services`, `about`, `rates`, `contact`, `stores`, `ship-to`, `banners`, `blog`, `policies`, `themes`, `misc`).
- Files: `<folder>-<section>-<description>[-desktop|-mobile].<ext>`, lower-case kebab-case, e.g. `banners-home-hero-free-storage-desktop.webp`, `stores-logo-generic-books.svg`.
- Banners: desktop 1920×640, mobile 800×1000. The website draws the banner title, subtitle and button as live text on the left (desktop) / bottom (mobile), so artwork keeps those areas calm and puts the illustration and sticker badge on the right / top.
- Every raster file is WebP (OG image is PNG for social-network compatibility) and ≤ 250 KB.

## Re-render

From `code/`:

```bash
npm install --prefix assets/tools/renderer        # once: sharp + opentype.js
node assets/tools/generate-sources.mjs            # only if you changed tools/art/*
node assets/tools/render.mjs                      # everything (needs Google Chrome)
node assets/tools/render.mjs banners              # only sources whose path contains "banners"
npx tsx assets/tools/validate-content.ts          # check JSON + media
```

`render.mjs` uses `C:/Program Files/Google/Chrome/Application/chrome.exe` (override with `CHROME_PATH`). Size, output name and alt text of each image are `<meta>` tags in its HTML source, so you can also edit a single HTML file by hand and re-render it. Note that `generate-sources.mjs` overwrites hand edits — edit `tools/art/` for permanent changes.

To change copy: edit `tools/content/*.mjs` and run `node assets/tools/content/build.mjs` (rewrites `pages.json` and `blog.json`); the other JSON files are edited directly. After launch, content is managed in Admin, not here.

## Figma

Open any `sources/<folder>/*.html` in a browser and copy the `<svg>` element, or import the `.svg` files directly — all shapes are plain vector paths. The logo text is outlined (no font needed); other images use Inter (Google Fonts).

## Placeholders

Legal details in the policies and footer are `[square-bracket placeholders]`. Sample testimonials on the home page are hidden (`visible: false`). See `D:\LalitNewProject\tworoutes\research\market-research-v2.2.md` §5–6 for everything the client must replace or confirm.
