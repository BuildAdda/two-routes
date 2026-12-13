import PDFDocument from 'pdfkit';
import type { Response } from 'express';
import { logger } from './logger';

interface InvoiceData {
  number: string;
  issuedAt?: Date | null;
  billTo?: { name?: string | null; email?: string | null; phone?: string | null; address?: string | null } | null;
  lines: { label?: string | null; amountINR?: number | null }[];
  subtotalINR?: number | null;
  gstPct?: number | null;
  gstINR?: number | null;
  totalINR?: number | null;
  currency?: string | null;
  totalInCurrency?: number | null;
  fxRate?: number | null;
}

interface Seller {
  companyName: string;
  legalName?: string;
  gstin?: string;
  officeAddress: string;
  supportEmail: string;
}

const NAVY = '#0b2545';
const TEAL = '#0d8b7e';
// PDF core fonts have no ₹ glyph, so amounts use "Rs.".
/** Keeps Content-Disposition safe: only filename-friendly characters. */
const safeFileName = (v: string) => v.replace(/[^a-zA-Z0-9._-]+/g, '-');

/** Headers are already sent while streaming, so a PDF error can only be logged and the response cut short. */
function pipeTo(doc: PDFKit.PDFDocument, res: Response, what: string): void {
  doc.on('error', (err: unknown) => {
    logger.error({ err, what }, 'PDF generation failed');
    res.destroy(err instanceof Error ? err : undefined);
  });
  doc.pipe(res);
}

const inr = (n: number | null | undefined) => `Rs. ${Number(n ?? 0).toLocaleString('en-IN')}`;

/** Streams a simple, printable GST invoice. */
export function streamInvoicePdf(res: Response, inv: InvoiceData, seller: Seller): void {
  const doc = new PDFDocument({ size: 'A4', margin: 48 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="invoice-${safeFileName(inv.number)}.pdf"`);
  pipeTo(doc, res, 'invoice');

  doc.fillColor(NAVY).fontSize(22).font('Helvetica-Bold').text('TwoRoutes', 48, 48);
  doc.fontSize(9).font('Helvetica').fillColor('#555').text(seller.legalName || seller.companyName, 48, 76);
  doc.text(seller.officeAddress, 48, 89, { width: 260 });
  if (seller.gstin) doc.text(`GSTIN: ${seller.gstin}`);
  doc.text(seller.supportEmail);

  doc.fillColor(TEAL).fontSize(16).font('Helvetica-Bold').text('TAX INVOICE', 350, 48, { width: 197, align: 'right' });
  doc.fillColor('#333').fontSize(9).font('Helvetica');
  doc.text(`Invoice no: ${inv.number}`, 350, 72, { width: 197, align: 'right' });
  doc.text(`Date: ${(inv.issuedAt ?? new Date()).toLocaleDateString('en-IN')}`, { width: 197, align: 'right' });

  doc.moveTo(48, 150).lineTo(547, 150).strokeColor('#dde3ea').stroke();
  doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(10).text('Bill to', 48, 162);
  doc.fillColor('#333').font('Helvetica').fontSize(9);
  const b = inv.billTo ?? {};
  for (const line of [b.name, b.email, b.phone, b.address]) {
    if (line) doc.text(line, { width: 300 });
  }

  let y = 240;
  doc.rect(48, y, 499, 22).fill(NAVY);
  doc.fillColor('#fff').font('Helvetica-Bold').text('Description', 58, y + 7).text('Amount', 440, y + 7, { width: 97, align: 'right' });
  y += 30;
  doc.font('Helvetica').fillColor('#333');
  for (const line of inv.lines) {
    doc.text(line.label ?? '', 58, y, { width: 360 }).text(inr(line.amountINR), 440, y, { width: 97, align: 'right' });
    y += 20;
  }
  doc.moveTo(48, y).lineTo(547, y).strokeColor('#dde3ea').stroke();
  y += 10;
  const totals: [string, string][] = [
    ['Taxable value', inr(inv.subtotalINR)],
    [`GST ${inv.gstPct ?? 18}%`, inr(inv.gstINR)],
    ['Total (INR)', inr(inv.totalINR)],
  ];
  if (inv.currency === 'USD' && inv.totalInCurrency) {
    totals.push([`Paid in USD (1 USD = Rs. ${inv.fxRate ?? '-'})`, `$${inv.totalInCurrency.toFixed(2)}`]);
  }
  for (const [label, value] of totals) {
    const bold = label.startsWith('Total');
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').text(label, 300, y, { width: 140 }).text(value, 440, y, { width: 97, align: 'right' });
    y += 18;
  }

  doc.fontSize(8).fillColor('#777').text(
    'This is a computer-generated invoice. Customs duty and taxes at destination are paid by the receiver and are not included.',
    48,
    760,
    { width: 499, align: 'center' },
  );
  doc.end();
}

interface LabelData {
  code: string;
  service: string;
  weightKg?: number | null;
  carrier?: string | null;
  trackingNumber?: string | null;
  address?: { fullName?: string | null; phone?: string | null; line1?: string | null; line2?: string | null; city?: string | null; state?: string | null; postalCode?: string | null; country?: string | null } | null;
  parcelsCount: number;
}

/** 4×6 inch shipping label (fits thermal printers). Courier labels replace this once a courier API is connected. */
export function streamLabelPdf(res: Response, label: LabelData, from: { companyName: string; warehouse: string; phone: string }): void {
  const doc = new PDFDocument({ size: [288, 432], margin: 16 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="label-${safeFileName(label.code)}.pdf"`);
  pipeTo(doc, res, 'label');
  doc.font('Helvetica-Bold').fontSize(16).fillColor(NAVY).text('TwoRoutes', 16, 16);
  doc.font('Helvetica').fontSize(8).fillColor('#333').text(`FROM: ${from.companyName}, ${from.warehouse} · ${from.phone}`, 16, 38, { width: 256 });
  doc.moveTo(16, 70).lineTo(272, 70).stroke();
  const a = label.address ?? {};
  doc.font('Helvetica-Bold').fontSize(9).text('SHIP TO', 16, 80);
  doc.font('Helvetica-Bold').fontSize(13).text(a.fullName ?? '', 16, 94, { width: 256 });
  doc.font('Helvetica').fontSize(11);
  for (const line of [a.line1, a.line2, `${a.city ?? ''}, ${a.state ?? ''} ${a.postalCode ?? ''}`, a.country, a.phone ? `Tel: ${a.phone}` : '']) {
    if (line) doc.text(line, { width: 256 });
  }
  doc.moveTo(16, 250).lineTo(272, 250).stroke();
  doc.font('Helvetica-Bold').fontSize(22).text(label.code, 16, 262, { width: 256, align: 'center' });
  doc.font('Helvetica').fontSize(10).text(`${label.service.toUpperCase()} · ${label.weightKg ?? '-'} kg · ${label.parcelsCount} parcel(s)`, 16, 292, { width: 256, align: 'center' });
  if (label.trackingNumber) {
    doc.font('Helvetica-Bold').fontSize(12).text(`${label.carrier ?? ''} AWB`, 16, 330, { width: 256, align: 'center' });
    doc.font('Courier-Bold').fontSize(18).text(label.trackingNumber, 16, 348, { width: 256, align: 'center' });
  }
  doc.end();
}
