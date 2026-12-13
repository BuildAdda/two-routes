import PDFDocument from 'pdfkit';
import { describe, expect, it } from 'vitest';
import { importDocument } from './docImport';

function makePdf(): Promise<Buffer> {
  return new Promise((resolve) => {
    const doc = new PDFDocument();
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.text('Privacy Policy');
    doc.moveDown();
    doc.text('We collect your name and email to ship parcels.');
    doc.end();
  });
}

describe('importDocument (real parsers)', () => {
  it('extracts text from a PDF', async () => {
    const buffer = await makePdf();
    const { html, type } = await importDocument({ buffer, mimetype: 'application/pdf', originalname: 'p.pdf' });
    expect(type).toBe('pdf');
    expect(html).toContain('We collect your name and email');
  }, 20_000);

  it('rejects a broken docx with a friendly message', async () => {
    await expect(importDocument({ buffer: Buffer.from([0x50, 0x4b, 3, 4, 1, 2]), mimetype: 'x', originalname: 'a.docx' })).rejects.toThrow(/could not read/);
  });
});
