import { describe, expect, it } from 'vitest';
import { escapeHtml, sanitizePage, sanitizeRichHtml } from './sanitize';

describe('HTML sanitiser', () => {
  it('removes scripts, event handlers and javascript: links', () => {
    const out = sanitizeRichHtml('<p onclick="x()">Hi<script>alert(1)</script></p><a href="javascript:alert(1)">x</a><img src="x" onerror="y()">');
    expect(out).not.toMatch(/script|onclick|onerror|javascript:/i);
    expect(out).toContain('<p>Hi</p>');
  });

  it('keeps headings, lists, tables, images and formatting; h1 becomes h2', () => {
    const html = '<h1>T</h1><h3>S</h3><ul><li><strong>a</strong></li></ul><table><tr><td colspan="2">c</td></tr></table><img src="https://x.test/a.webp" alt="A">';
    const out = sanitizeRichHtml(html);
    expect(out).toContain('<h2>T</h2>');
    expect(out).toContain('<h3>S</h3>');
    expect(out).toContain('<strong>a</strong>');
    expect(out).toContain('colspan="2"');
    expect(out).toMatch(/<img src="https:\/\/x.test\/a.webp" alt="A" loading="lazy" \/?>/);
  });

  it('adds rel=noopener noreferrer to external and new-tab links', () => {
    expect(sanitizeRichHtml('<a href="https://ex.com" target="_blank">x</a>')).toContain('rel="noopener noreferrer"');
    expect(sanitizeRichHtml('<a href="/rates">x</a>')).toBe('<a href="/rates">x</a>');
  });

  it('drops iframes and styles with their content', () => {
    expect(sanitizeRichHtml('<iframe src="https://x"></iframe><style>p{}</style><p>ok</p>')).toBe('<p>ok</p>');
  });

  it('sanitises only HTML blocks of a page', () => {
    const page = sanitizePage({
      blocks: [
        { id: 'a', type: 'richText', visible: true, html: '<p>x<script>y</script></p>' },
        { id: 'b', type: 'calculator', visible: true, compact: false },
      ],
    });
    expect(page.blocks[0]).toMatchObject({ html: '<p>x</p>' });
    expect(page.blocks[1]).toMatchObject({ type: 'calculator' });
  });

  it('escapes plain text', () => {
    expect(escapeHtml('<b>"&\'')).toBe('&lt;b&gt;&quot;&amp;&#39;');
  });
});
