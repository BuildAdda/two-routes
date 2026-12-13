// Regenerates the seed JSON that is authored as JS (pages + policies + blog).
// Usage (from code/): node assets/tools/content/build.mjs
// navigation.json, branding.json, faqs.json, stores.json and banners.json are edited directly.
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAGES } from './pages.mjs';
import { BLOG } from './blog.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, '../../../apps/api/src/seed/content');
const write = (name, data) => {
  writeFileSync(resolve(out, name), `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  console.log(`wrote ${name} (${data.length} items)`);
};
write('pages.json', PAGES);
write('blog.json', BLOG);
