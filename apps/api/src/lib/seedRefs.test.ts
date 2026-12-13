import { describe, expect, it } from 'vitest';
import { resolveMediaRefs } from './seedRefs';

describe('seed media references', () => {
  const refs = new Map([['home/home-hero.webp', { url: 'http://api/api/media/X1', mediaId: 'm1', alt: 'Hero', width: 1600, height: 900 }]]);
  it('replaces strings and enriches image objects', () => {
    const missing = new Set<string>();
    const out = resolveMediaRefs({ a: 'media:home/home-hero.webp', img: { url: 'media:home/home-hero.webp', alt: '' }, n: 1, other: 'media:x/y.png' }, refs, missing);
    expect(out.a).toBe('http://api/api/media/X1');
    expect(out.img).toEqual({ url: 'http://api/api/media/X1', alt: 'Hero', mediaId: 'm1', width: 1600, height: 900 });
    expect(out.other).toBe('media:x/y.png');
    expect([...missing]).toEqual(['x/y.png']);
  });
});
