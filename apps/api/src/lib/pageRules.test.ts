import { describe, expect, it } from 'vitest';
import { checkCreatePage, checkDeletePage, checkUpdatePage, validBlocks } from './pageRules';

describe('storefront page rules', () => {
  it('blocks reserved slugs for custom pages', () => {
    expect(checkCreatePage({ slug: 'rates', kind: 'custom' })).toMatch(/already used/);
    expect(checkCreatePage({ slug: 'login', kind: 'custom' })).toMatch(/already used/);
    expect(checkCreatePage({ slug: 'diwali-offers', kind: 'custom' })).toBeNull();
    expect(checkCreatePage({ slug: 'new-thing', kind: 'system' })).toMatch(/Built-in/);
    expect(checkCreatePage({ slug: 'refund-policy', kind: 'policy' })).toBeNull();
  });

  it('protects system pages and privacy/terms', () => {
    expect(checkUpdatePage({ slug: 'home', kind: 'system' }, { slug: 'home2', kind: 'system' })).toMatch(/cannot be changed/);
    expect(checkUpdatePage({ slug: 'privacy', kind: 'policy' }, { slug: 'privacy', kind: 'custom' })).toMatch(/cannot be changed/);
    expect(checkUpdatePage({ slug: 'home', kind: 'system' }, { slug: 'home', kind: 'system' })).toBeNull();
    expect(checkUpdatePage({ slug: 'a', kind: 'custom' }, { slug: 'faqs', kind: 'custom' })).toMatch(/already used/);
    expect(checkDeletePage({ slug: 'home', kind: 'system' })).toMatch(/cannot be deleted/);
    expect(checkDeletePage({ slug: 'terms', kind: 'policy' })).toMatch(/cannot be deleted/);
    expect(checkDeletePage({ slug: 'cookie-policy', kind: 'policy' })).toBeNull();
  });

  it('drops invalid blocks on read and reports them', () => {
    const bad: unknown[] = [];
    const blocks = validBlocks(
      [{ id: 'a', type: 'calculator' }, { id: 'b', type: 'hero' }, { type: 'nope' }, null],
      (i) => bad.push(i),
    );
    expect(blocks.map((b) => b.id)).toEqual(['a']);
    expect(bad).toEqual([1, 2, 3]);
  });
});
