import { DEFAULT_TEMPLATES, Template, renderTemplate } from '@tworoutes/db';

interface Loaded {
  subject?: string;
  body: string;
}

const cache = new Map<string, { value: Loaded | null; at: number }>();
const TTL_MS = 5 * 60_000;

/** Admin-edited template → default template → generic template. */
export async function loadTemplate(key: string, channel: 'email' | 'whatsapp'): Promise<Loaded> {
  const cacheKey = `${channel}:${key}`;
  const hit = cache.get(cacheKey);
  let found: Loaded | null;
  if (hit && Date.now() - hit.at < TTL_MS) {
    found = hit.value;
  } else {
    const doc = await Template.findOne({ key, channel, active: true }).select('subject body').lean();
    const fallback = DEFAULT_TEMPLATES.find((t) => t.key === key && t.channel === channel);
    found = doc ? { subject: doc.subject ?? undefined, body: doc.body } : fallback ? { subject: fallback.subject, body: fallback.body } : null;
    cache.set(cacheKey, { value: found, at: Date.now() });
  }
  if (found) return found;
  if (key !== 'generic') return loadTemplate('generic', channel);
  return { subject: '{{title}}', body: '{{body}}' };
}

export function render(t: Loaded, vars: Record<string, string | number>) {
  return { subject: t.subject ? renderTemplate(t.subject, vars) : undefined, body: renderTemplate(t.body, vars) };
}

/** Placeholder names in order of first use — used for WhatsApp approved-template parameters. */
export function placeholderOrder(body: string): string[] {
  const names: string[] = [];
  for (const match of body.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g)) {
    const name = match[1];
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}
