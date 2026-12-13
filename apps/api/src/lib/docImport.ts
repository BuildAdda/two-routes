// "Import from Word or PDF" for policy pages: file → sanitised HTML (not saved).
import { AppError } from './http';
import { logger } from './logger';
import { escapeHtml, sanitizeRichHtml } from './sanitize';

export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const PDF_MIME = 'application/pdf';

/** Detects the type from magic bytes (browsers sometimes send a generic mime). */
export function detectDocType(buffer: Buffer, mime: string, filename: string): 'docx' | 'pdf' | null {
  if (buffer.subarray(0, 5).toString('latin1') === '%PDF-') return 'pdf';
  const isZip = buffer.length > 4 && buffer[0] === 0x50 && buffer[1] === 0x4b;
  if (isZip && (mime === DOCX_MIME || /\.docx$/i.test(filename))) return 'docx';
  return null;
}

/** Heuristic: short single line without end punctuation = heading. */
function looksLikeHeading(line: string): boolean {
  if (line.length > 90 || line.length < 2) return false;
  if (/[.,;:]$/.test(line)) return false;
  return /^(\d+(\.\d+)*[.)]?\s+)?[A-Z0-9]/.test(line) && line.split(/\s+/).length <= 12;
}

/** Converts extracted plain text into paragraphs / headings / bullet lists. Exported for tests. */
export function textToHtml(text: string): string {
  const blocks = text
    .replace(/\r\n?/g, '\n')
    .replace(/\f/g, '\n\n')
    .split(/\n\s*\n/)
    .map((b) => b.split('\n').map((l) => l.trim()).filter(Boolean))
    .filter((lines) => lines.length > 0);

  const out: string[] = [];
  for (const raw of blocks) {
    const lines = raw.filter((l) => !PAGE_MARKER_RX.test(l));
    if (lines.length === 0) continue;
    // Width of a "full" wrapped line in this block; a shorter line ending a sentence closes a paragraph.
    const fullWidth = Math.max(...lines.map((l) => l.length));
    let para: string[] = [];
    let list: { ordered: boolean; items: string[] } | null = null;
    const flushPara = (): void => {
      if (para.length) out.push(`<p>${escapeHtml(para.join(' ').replace(/\s+/g, ' '))}</p>`);
      para = [];
    };
    const flushList = (): void => {
      if (list?.items.length) {
        const items = list.items.map((i) => `<li>${escapeHtml(i)}</li>`).join('');
        out.push(list.ordered ? `<ol>${items}</ol>` : `<ul>${items}</ul>`);
      }
      list = null;
    };

    lines.forEach((line, i) => {
      const bullet = BULLET_RX.exec(line);
      // A lone numbered line ("1. Introduction") is a heading, not a one-item list.
      const neighbourIsBullet = BULLET_RX.test(lines[i - 1] ?? '') || BULLET_RX.test(lines[i + 1] ?? '');
      if (bullet && !neighbourIsBullet && /^\d/.test(bullet[1] ?? '') && looksLikeHeading(line)) {
        flushPara();
        flushList();
        out.push(`<h2>${escapeHtml(line)}</h2>`);
        return;
      }
      if (bullet) {
        flushPara();
        const ordered = /^\d/.test(bullet[1] ?? '');
        if (!list || list.ordered !== ordered) {
          flushList();
          list = { ordered, items: [] };
        }
        list.items.push(line.slice(bullet[0].length));
        return;
      }
      // Wrapped continuation of the previous bullet item.
      if (list && para.length === 0 && !looksLikeHeading(line) && /^[a-z(]/.test(line)) {
        const last = list.items.length - 1;
        list.items[last] = `${list.items[last] ?? ''} ${line}`;
        return;
      }
      flushList();
      const next = lines[i + 1];
      const prevEndsSentence = para.length === 0 || /[.!?:]["')\]]?$/.test(para[para.length - 1] ?? '');
      if (prevEndsSentence && looksLikeHeading(line) && (next === undefined || !/^[a-z]/.test(next))) {
        flushPara();
        out.push(`<h2>${escapeHtml(line)}</h2>`);
        return;
      }
      para.push(line);
      const endsSentence = /[.!?:]["')\]]?$/.test(line);
      if (endsSentence && line.length < fullWidth * 0.8) flushPara();
    });
    flushPara();
    flushList();
  }
  return out.join('\n');
}

/** pdf-parse page separators ("-- 1 of 3 --") and bare page numbers ("Page 2", "2 / 5"). */
const PAGE_MARKER_RX = /^(--\s*\d+\s+of\s+\d+\s*--|page\s+\d+(\s+of\s+\d+)?|\d+\s*\/\s*\d+)$/i;
const BULLET_RX = /^([•\-*–]|\d+[.)])\s+/;

async function docxToHtml(buffer: Buffer): Promise<string> {
  const mammoth = await import('mammoth');
  const result = await mammoth.convertToHtml({ buffer });
  for (const message of result.messages ?? []) {
    if (message.type === 'error') logger.warn({ message: message.message }, 'Word import warning');
  }
  return result.value;
}

async function pdfToHtml(buffer: Buffer): Promise<string> {
  const { PDFParse } = await import('pdf-parse');
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const result = await parser.getText();
    return textToHtml(result.text ?? '');
  } finally {
    await parser.destroy().catch((err: unknown) => logger.warn({ err }, 'PDF parser cleanup failed'));
  }
}

export async function importDocument(file: { buffer: Buffer; mimetype: string; originalname: string }): Promise<{ html: string; type: 'docx' | 'pdf' }> {
  const type = detectDocType(file.buffer, file.mimetype, file.originalname);
  if (!type) throw AppError.badRequest('Please upload a Word (.docx) or PDF file');
  let raw: string;
  try {
    raw = type === 'docx' ? await docxToHtml(file.buffer) : await pdfToHtml(file.buffer);
  } catch (err) {
    logger.warn({ err, type, name: file.originalname }, 'Document import failed');
    throw AppError.badRequest(`We could not read this ${type === 'docx' ? 'Word' : 'PDF'} file. Please check it opens correctly and try again.`);
  }
  const html = sanitizeRichHtml(raw);
  if (!html) throw AppError.badRequest('No text was found in this file. Scanned PDFs (images) cannot be imported; please paste the text instead.');
  return { html, type };
}
