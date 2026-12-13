// Seed helper: replaces "media:<folder>/<file>" references in content JSON with real URLs.
// Pure (no I/O) so it is unit-tested.

export interface MediaRefTarget {
  url: string;
  mediaId: string;
  alt: string;
  width?: number;
  height?: number;
}

const PREFIX = 'media:';

/**
 * Walks any JSON value. Strings "media:folder/file" become the public URL; image objects
 * `{ url: "media:..." }` also get mediaId and width/height (and alt when missing).
 * Unknown references are reported in `missing` and left unchanged.
 */
export function resolveMediaRefs<T>(value: T, refs: Map<string, MediaRefTarget>, missing: Set<string> = new Set()): T {
  const walk = (node: unknown): unknown => {
    if (typeof node === 'string') {
      if (!node.startsWith(PREFIX)) return node;
      const key = node.slice(PREFIX.length).trim().toLowerCase();
      const hit = refs.get(key);
      if (!hit) missing.add(key);
      return hit ? hit.url : node;
    }
    if (Array.isArray(node)) return node.map(walk);
    if (node && typeof node === 'object') {
      const obj = node as Record<string, unknown>;
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(obj)) out[k] = walk(v);
      const url = obj.url;
      if (typeof url === 'string' && url.startsWith(PREFIX)) {
        const hit = refs.get(url.slice(PREFIX.length).trim().toLowerCase());
        if (hit) {
          out.mediaId = out.mediaId ?? hit.mediaId;
          if (out.width === undefined && hit.width) out.width = hit.width;
          if (out.height === undefined && hit.height) out.height = hit.height;
          if (!out.alt) out.alt = hit.alt;
        }
      }
      return out;
    }
    return node;
  };
  return walk(value) as T;
}
