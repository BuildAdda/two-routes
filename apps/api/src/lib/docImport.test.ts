import { describe, expect, it } from 'vitest';
import { detectDocType, textToHtml } from './docImport';

describe('document import', () => {
  it('turns PDF text into headings, paragraphs and lists', () => {
    const html = textToHtml('1. Introduction\n\nWe collect your name\nand email.\n\n• one\n• two <b>');
    expect(html).toContain('<h2>1. Introduction</h2>');
    expect(html).toContain('<p>We collect your name and email.</p>');
    expect(html).toContain('<ul><li>one</li><li>two &lt;b&gt;</li></ul>');
  });

  it('detects file types from content', () => {
    expect(detectDocType(Buffer.from('%PDF-1.7 ...'), 'application/octet-stream', 'x.bin')).toBe('pdf');
    expect(detectDocType(Buffer.from([0x50, 0x4b, 3, 4, 0]), 'application/zip', 'policy.docx')).toBe('docx');
    expect(detectDocType(Buffer.from('hello'), 'text/plain', 'a.txt')).toBeNull();
  });
});

describe('textToHtml (PDF layout)', () => {
  it('splits wrapped PDF text into headings, paragraphs and lists and drops page markers', () => {
    const text = [
      'Privacy Policy',
      'We collect your name, email and phone number when you create an account with',
      'us. This helps us deliver your parcels.',
      'We never sell your data to anyone for any reason at all, now or in the future.',
      'Your rights',
      '• Access your data',
      '• Correct your data',
      '-- 1 of 1 --',
    ].join('\n');
    const html = textToHtml(text);
    expect(html).toContain('<h2>Privacy Policy</h2>');
    expect(html).toContain('<h2>Your rights</h2>');
    expect(html).toContain('<p>We collect your name, email and phone number when you create an account with us. This helps us deliver your parcels.</p>');
    expect(html).toContain('<ul><li>Access your data</li><li>Correct your data</li></ul>');
    expect(html).not.toContain('1 of 1');
    expect((html.match(/<p>/g) ?? []).length).toBe(2);
  });
});
