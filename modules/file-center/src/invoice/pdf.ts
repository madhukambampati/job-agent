/** Direct, browser-local A4 export. Text is rasterized with the browser's actual script shaping. */
import { InvoiceTextLayer } from "./text-layer";
import { formatMoney, type Invoice, type Party, type Totals } from "./engine";
import { displayInvoiceNumber } from "./numbers";
import { formatMessage } from "@platform/i18n";

const W = 794, H = 1123, M = 48;

/** Date-only civil values use the same local-date rules as the print preview. */
export function invoiceDate(iso: string, locale: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const [y, m, d] = iso.split("-").map(Number);
  try { return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(y, m - 1, d)); } catch { return iso; }
}

export async function invoicePdf(inv: Invoice, totals: Totals, locale: string, onProgress: (page: number) => void = () => {}, tx: (source: string, vars?: Record<string, string | number>) => string = (source, vars) => formatMessage(source, "en", vars), notice = "", selectable = true) {
  const BOTTOM = H - (notice ? 84 : 62);
  if (Object.keys(totals.errors).length) throw new Error(tx("Fix the highlighted fields before downloading."));
  const { newPdf, savePdf, openPdf } = await import("@platform/pdf-tools/engine");
  await document.fonts.ready;
  const pdf = await newPdf();
  pdf.setTitle(`${inv.title || tx("Invoice")} ${inv.number}`); pdf.setProducer("Toolkit — local invoice export");
  const c = document.createElement("canvas"); c.width = W * 2; c.height = H * 2;
  const x = c.getContext("2d");
  if (!x) throw new Error(tx("Your browser could not create the PDF preview. Try Print / Save as PDF."));
  const ctx = x;
  const family = getComputedStyle(document.body).fontFamily;
  const rtl = /^ar(?:-|$)/i.test(locale);
  let y = M, pages = 0, totalBytes = 0;
  let layer: InvoiceTextLayer | undefined;
  const money = (n: bigint) => formatMoney(n, inv.currency, locale);
  const font = (size = 12, bold = false) => { ctx.font = `${bold ? 700 : 400} ${size}px ${family}`; ctx.textBaseline = "top"; ctx.direction = rtl ? "rtl" : "ltr"; };
  const segmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter(locale, { granularity: "grapheme" }) : null;
  function lines(text: string, width: number, size = 12, bold = false): string[] {
    if (text.length > 50_000) throw new Error(tx("A field is too long to fit safely. Shorten it or split the invoice."));
    font(size, bold);
    const result: string[] = [];
    for (const paragraph of text.split("\n")) {
      let line = "";
      for (const word of paragraph.split(/(\s+)/u)) {
        if (!word) continue;
        if (line && ctx.measureText(line + word).width > width) { result.push(line.trimEnd()); line = ""; }
        if (ctx.measureText(word).width > width) {
          for (const part of segmenter ? [...segmenter.segment(word)].map(s => s.segment) : [...word]) {
            if (line && ctx.measureText(line + part).width > width) { result.push(line); line = ""; }
            line += part;
          }
        } else line += line ? word : word.trimStart();
      }
      result.push(line.trimEnd());
    }
    return result;
  }
  function paint(text: string, left: number, top: number, width: number, size = 12, bold = false, align: "start" | "end" = "start", colour = "#12233f"): number {
    const rows = lines(text, width, size, bold);
    font(size, bold); ctx.fillStyle = colour;
    const right = align === "end" ? !rtl : rtl;
    ctx.textAlign = right ? "right" : "left";
    rows.forEach((row, i) => {
      const y = top + i * size * 1.4;
      ctx.fillText(row, right ? left + width : left, y);
      if (layer) {
        const rowWidth = ctx.measureText(row).width;
        layer.line(row, right ? left + width - rowWidth : left, y, size, rowWidth, char => ctx.measureText(char).width);
      }
    });
    return rows.length * size * 1.4;
  }
  function start() {
    layer = selectable ? new InvoiceTextLayer() : undefined;
    ctx.setTransform(2, 0, 0, 2, 0, 0); ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, H); y = M;
    ctx.fillStyle = "#0f766e"; ctx.fillRect(M, 27, W - M * 2, 3);
  }
  async function finish() {
    if (++pages > 50) throw new Error(tx("This invoice needs more than 50 pages. Split it into smaller invoices."));
    if (notice) paint(notice, M, H - 70, W - M * 2, 9, false, "start", "#475569");
    paint(`${inv.number || inv.title} · ${pages}`, M, H - 39, W - M * 2, 10, false, "end", "#475569");
    const blob = await new Promise<Blob>((resolve, reject) => c.toBlob(b => b ? resolve(b) : reject(new Error(tx("The PDF page could not be drawn."))), "image/png"));
    totalBytes += blob.size;
    if (totalBytes > 32 * 1024 * 1024) throw new Error(tx("This invoice is too large for a safe local export. Try fewer items or a smaller logo."));
    const image = await pdf.embedPng(new Uint8Array(await blob.arrayBuffer()));
    const page = pdf.addPage([595.28, 841.89]);
    page.drawImage(image, { x: 0, y: 0, width: 595.28, height: 841.89 });
    layer?.attach(page, W, H);
    onProgress(pages); await new Promise<void>(r => requestAnimationFrame(() => r()));
  }
  async function ensure(height: number, table = false) {
    if (height > BOTTOM - M - 80) throw new Error(tx("An invoice item is too tall for a page. Shorten its description or split it into separate items."));
    if (y + height > BOTTOM) { await finish(); start(); y += paint(tx("{title} {number} — continued", { title: inv.title || tx("Invoice"), number: inv.number }), M, y, W - M * 2, 15, true) + 16; if (table) tableHeader(); }
  }
  const widths = [306, 52, 106, 68, 166];
  const column = (i: number) => rtl ? W - M - widths.slice(0, i + 1).reduce((n, width) => n + width, 0) : M + widths.slice(0, i).reduce((n, width) => n + width, 0);
  function tableHeader() {
    const labels = [tx("Description"), tx("Qty"), tx("Unit price"), inv.taxLabel || tx("Tax"), tx("Amount")];
    const height = Math.max(...labels.map((s, i) => lines(s, widths[i]! - 12, 11, true).length * 15.4)) + 16;
    if (height > 120) throw new Error(tx("Shorten the tax label so the table heading fits on each page."));
    ctx.fillStyle = "#e1f4f1"; ctx.fillRect(M, y - 5, W - M * 2, height);
    labels.forEach((s, i) => { paint(s, column(i) + 6, y, widths[i]! - 12, 11, true, i ? "end" : "start"); }); y += height;
  }
  const partyLines = (p: Party) => [p.name, p.address, p.email, p.phone, p.taxId].filter(Boolean).join("\n");
  try {
    start();
    if (lines(inv.title || tx("Invoice"), W - M * 2, 28, true).length > 3 || lines(`${tx("Number")}: ${inv.number}`, W - M * 2).length > 4) throw new Error(tx("Shorten the invoice title or number so the heading fits on the page."));
    y += paint(inv.title || tx("Invoice"), M, y, W - M * 2, 28, true) + 8;
    y += paint(`${tx("Number")}: ${inv.number}\n${tx("Issued")}: ${invoiceDate(inv.issueDate, locale)}${inv.dueDate ? `\n${tx("Due")}: ${invoiceDate(inv.dueDate, locale)}` : ""}`, M, y, W - M * 2, 12) + 22;
    if (inv.logo) {
      const logo = new Image(); logo.src = inv.logo; await logo.decode();
      if (logo.naturalWidth * logo.naturalHeight > 16_000_000) throw new Error(tx("Use a logo of 16 megapixels or less."));
      const k = Math.min(150 / logo.naturalWidth, 64 / logo.naturalHeight, 1);
      ctx.drawImage(logo, M, y, logo.naturalWidth * k, logo.naturalHeight * k); y += logo.naturalHeight * k + 16;
    }
    const pw = (W - M * 2 - 32) / 2;
    const seller = partyLines(inv.seller), client = partyLines(inv.client);
    const ph = Math.max(lines(seller, pw).length, lines(client, pw).length) * 16.8 + 30;
    await ensure(ph + 40);
    const sellerX = rtl ? M + pw + 32 : M, clientX = rtl ? M : M + pw + 32;
    paint(tx("From"), sellerX, y, pw, 11, true); paint(tx("Bill to"), clientX, y, pw, 11, true);
    paint(seller, sellerX, y + 22, pw); paint(client, clientX, y + 22, pw); y += ph + 22;
    await ensure(145); tableHeader();
    for (const [i, item] of inv.items.entries()) {
      const values = [item.description || tx("Item {item}", { item: i + 1 }), displayInvoiceNumber(item.quantity, locale), displayInvoiceNumber(item.unitPrice, locale), item.taxRate ? `${displayInvoiceNumber(item.taxRate, locale)}%` : "", money(totals.lines[i]!.net)];
      const height = Math.max(...values.map((s, j) => lines(s, widths[j]! - 12).length * 16.8)) + 18;
      await ensure(height, true);
      values.forEach((s, j) => { paint(s, column(j) + 6, y, widths[j]! - 12, 12, false, j ? "end" : "start"); });
      y += height; ctx.strokeStyle = "#dce5ec"; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(M, y - 8); ctx.lineTo(W - M, y - 8); ctx.stroke();
    }
    const summary: [string, string, boolean?][] = [[tx("Subtotal"), money(totals.subtotal)]];
    if (totals.discount > 0n) summary.push([`${tx("Discount")}${inv.discount.type === "percent" ? ` (${displayInvoiceNumber(inv.discount.value, locale)}%)` : ""}`, `−${money(totals.discount)}`]);
    for (const tax of totals.taxes.filter(t => t.tax !== 0n)) summary.push([tx("{label} {rate}% on {amount}", { label: inv.taxLabel || tx("Tax"), rate: displayInvoiceNumber(tax.rate, locale), amount: money(tax.taxable) }), money(tax.tax)]);
    if (totals.shipping > 0n) summary.push([tx("Shipping"), money(totals.shipping)]);
    summary.push([tx("Total"), money(totals.total), true]);
    if (totals.paid > 0n) summary.push([tx("Paid"), `−${money(totals.paid)}`], [tx("Balance due"), money(totals.balanceDue), true]);
    y += 14;
    for (const [label, amount, bold] of summary) {
      const height = Math.max(lines(label, 250, 12, bold).length, lines(amount, 170, 12, bold).length) * 16.8 + 10;
      await ensure(height); paint(label, rtl ? M + 180 : W - M - 430, y, 250, 12, bold); paint(amount, rtl ? M : W - M - 170, y, 170, 12, bold, "end"); y += height;
    }
    for (const [label, text] of [["Notes", inv.notes], ["Payment terms and details", inv.terms]]) {
      if (!text) continue;
      await ensure(65); y += 18; y += paint(tx(label!), M, y, W - M * 2, 12, true) + 8;
      for (const line of lines(text!, W - M * 2)) { await ensure(18); paint(line, M, y, W - M * 2); y += 17; }
    }
    await finish();
    const bytes = await savePdf(pdf);
    if ((await openPdf(bytes)).getPageCount() !== pages) throw new Error(tx("The saved PDF did not pass its page-count check. Retry or use Print / Save as PDF."));
    return { blob: new Blob([bytes as BlobPart], { type: "application/pdf" }), pages };
  } finally { c.width = c.height = 0; }
}
