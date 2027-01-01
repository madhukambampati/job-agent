import { PDFHexString, PDFName, type PDFPage } from "@cantoo/pdf-lib";

/** Place RTL letters in visual order for PDF viewers. Preserve each embedded
 * numeric or Latin run (including decimal separators and invoice hyphens). */
function visualOrder(text: string) {
  const points = [...text];
  const rtl = /[\p{Script=Arabic}\p{Script=Hebrew}]/u;
  if (!rtl.test(text)) return points;
  const first = points.find(c => /\p{L}/u.test(c));
  if (!first) return points;
  const baseRtl = rtl.test(first);
  let start = -1, end = -1;
  for (let i = 0; i <= points.length; i++) {
    const char = points[i];
    if (char && !/[\p{L}\p{N}]/u.test(char)) continue;
    if (char && (rtl.test(char) && /\p{L}/u.test(char)) !== baseRtl) {
      if (start < 0) start = i;
      end = i;
    } else if (start >= 0) {
      while (start < end) {
        [points[start], points[end]] = [points[end], points[start]];
        start++; end--;
      }
      start = -1;
    }
  }
  return baseRtl ? points.reverse() : points;
}

interface Glyph { code: number; width: number }
const hex = (code: number) => code.toString(16).padStart(2, "0");

/** A standard, non-painting font with a document-local Unicode map. Only
 * printable WinAnsi codes are used. No user-supplied string is a PDF operator. */
function registerFont(page: PDFPage, key: string, glyphs: Map<string, Glyph>) {
  const ctx = page.doc.context;
  const widths = Array<number>(224).fill(0);
  const entries: string[] = [];
  for (const [char, { code, width }] of glyphs) {
    widths[code - 32] = width;
    // ToUnicode expects UTF-16BE without the byte order mark, including surrogate pairs.
    entries.push(`<${hex(code)}> <${PDFHexString.fromText(char).asString().slice(4)}>`);
  }
  const map = [
    "/CIDInit /ProcSet findresource begin", "12 dict begin", "begincmap",
    "/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def",
    "/CMapName /Invoice-UCS def", "/CMapType 2 def",
    "1 begincodespacerange", "<20> <FF>", "endcodespacerange",
  ];
  for (let i = 0; i < entries.length; i += 100) {
    const group = entries.slice(i, i + 100);
    map.push(`${group.length} beginbfchar`, ...group, "endbfchar");
  }
  map.push("endcmap", "CMapName currentdict /CMap defineresource pop", "end", "end");
  const font = ctx.obj({
    Type: "Font", Subtype: "Type1", BaseFont: "Helvetica", Encoding: "WinAnsiEncoding",
    FirstChar: 32, LastChar: 255, Widths: widths, ToUnicode: ctx.register(ctx.flateStream(map.join("\n"))),
  });
  page.node.setFontDictionary(PDFName.of(key), ctx.register(font));
}

/** One layer per output page. Canvas keeps shaping complex scripts and
 * drawing the original page. PDF rendering mode 3 adds only the searchable
 * text, positioned on those same painted lines, without a second ink pass. */
export class InvoiceTextLayer {
  private fonts: Map<string, Glyph>[] = [];
  private lines: string[] = [];
  private current() {
    return this.fonts.at(-1) ?? this.next();
  }
  private next() {
    const glyphs = new Map<string, Glyph>([[" ", { code: 32, width: 250 }]]);
    this.fonts.push(glyphs);
    return glyphs;
  }

  line(text: string, x: number, top: number, size: number, width: number, measure: (char: string) => number) {
    if (!text || width <= 0) return;
    let units = 0;
    const groups: { font: number; codes: string }[] = [];
    for (const char of visualOrder(text)) {
      let font = this.current();
      let glyph = font.get(char);
      if (!glyph) {
        // Reserve code 32 for space and avoid undefined WinAnsi codes 127–160.
        if (font.size === 190) font = this.next();
        const code = font.size + (font.size < 95 ? 32 : 66);
        glyph = { code, width: Math.max(0, Math.round(measure(char) * 1000 / size)) };
        font.set(char, glyph);
      }
      units += glyph.width;
      if (groups.at(-1)?.font !== this.fonts.length) groups.push({ font: this.fonts.length, codes: "" });
      groups.at(-1)!.codes += hex(glyph.code);
    }
    if (!units) return;
    const scale = width * 1000 / (units * size);
    this.lines.push(`${scale.toFixed(6)} 0 0 -1 ${x.toFixed(3)} ${(top + size * 0.8).toFixed(3)} Tm`);
    for (const group of groups) this.lines.push(`/Invoice${group.font} ${size} Tf <${group.codes}> Tj`);
  }

  attach(page: PDFPage, width: number, height: number) {
    this.fonts.forEach((glyphs, i) => registerFont(page, `Invoice${i + 1}`, glyphs));
    const ctx = page.doc.context;
    const ops = ["q", `${page.getWidth() / width} 0 0 -${page.getHeight() / height} 0 ${page.getHeight()} cm`, "BT", "3 Tr", ...this.lines, "ET", "Q"];
    page.node.addContentStream(ctx.register(ctx.flateStream(ops.join("\n"))));
  }
}
