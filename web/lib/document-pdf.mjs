import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

// Read only these two trusted, bundled fonts. No remote fonts, user-provided
// font bytes, HTML renderer, canvas or external links enter the PDF.
async function fontFiles() {
  if (typeof window === 'undefined') {
    // The Node regression tests use the same assets without a Vite loader.
    const { readFile } = process.getBuiltinModule('node:fs/promises');
    return Promise.all([
      readFile(new URL(import.meta.resolve('pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf'))),
      readFile(new URL(import.meta.resolve('pdfjs-dist/standard_fonts/LiberationSans-Bold.ttf'))),
    ]);
  }
  const assets = await Promise.all([
    import('pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf?inline'),
    import('pdfjs-dist/standard_fonts/LiberationSans-Bold.ttf?inline'),
  ]);
  return assets.map(asset => Uint8Array.from(atob(asset.default.split(',')[1]), ch => ch.charCodeAt(0)));
}

class LayoutError extends Error {}
const width = 612, height = 792;
const ink = value => rgb(...value.match(/../g).map(byte => Number.parseInt(byte, 16) / 255));

async function embed(doc, data) {
  const font = await doc.embedFont(data, { subset:true, features:{liga:false,clig:false,kern:false} });
  const supported = new Set(font.getCharacterSet());
  // Glyph advances are additive with ligatures and kerning disabled. Cache
  // measurements by glyph so a long unbroken URL cannot cause quadratic work.
  const widths = new Map();
  function measure(ch) {
    if (!supported.has(ch.codePointAt(0))) {
      throw new LayoutError('The PDF font cannot display every character. Use DOCX to keep the complete text.');
    }
    if (!widths.has(ch)) widths.set(ch, font.widthOfTextAtSize(ch, 1));
    return widths.get(ch);
  }
  return { font, measure };
}

function wrap(row, face, available) {
  const lines = [];
  const normalized = row.text.normalize('NFC').trim().replace(/\s+/gu, ' ');
  const advance = ch => row.size * face.measure(ch);
  const space = advance(' ');
  let line = '', used = 0;
  const flush = () => {
    lines.push(line);
    available -= lines.length === 1 ? row.indent : 0;
    line = ''; used = 0;
  };
  for (const word of normalized.split(' ')) {
    let wordWidth = 0;
    for (const ch of word) wordWidth += advance(ch);
    // A very long first token (e.g. a portfolio URL) must share its first
    // line with the bullet, even when the token itself needs to be split.
    const markerOnly = row.indent && !lines.length && line.length === 1;
    if (line && !markerOnly && used + space + wordWidth > available) flush();
    if (line) { line += ' '; used += space; }
    for (const ch of word) {
      const amount = advance(ch);
      if (used + amount > available) flush();
      line += ch;
      used += amount;
    }
  }
  if (line) flush();
  return lines;
}

function paginate({ rows, margin, size, leading, color, thickness, spacing = 1 }, regular, bold) {
  const blocks = rows.map(row => {
    const face = row.bold ? bold : regular;
    const pointSize = row.size ?? size;
    const lines = wrap({ ...row, size:pointSize }, face, width - 2 * margin);
    return { ...row, lines, font:face.font, step:pointSize * leading, size:pointSize, color:ink(row.color ?? color),
      before:row.before * spacing, after:row.after * spacing };
  });
  const bottom = height - margin;
  const pages = [];
  let page, y;
  function nextPage() {
    if (pages.length >= 40) throw new LayoutError('PDF export is limited to 40 pages. Try Compact, shorten the text or download DOCX.');
    page = { lines:[], rules:[] };
    pages.push(page);
    y = margin;
  }
  nextPage();
  for (const [index, block] of blocks.entries()) {
    const { lines, step, size, font, color } = block;
    const next = blocks[index + 1];
    // Reserve the first two lines and keep a heading or closing with the
    // following content. The page boundary itself does not add paragraph gaps.
    const own = (block.keepLines ? lines.length : Math.min(lines.length, 2)) * step;
    const follow = block.keepNext && next
      ? block.after + next.before + next.step * (next.keepLines ? next.lines.length : 1) : 0;
    if (y !== margin && y + block.before + own + follow > bottom) nextPage();
    if (y !== margin) y += block.before;
    for (const [lineIndex, line] of lines.entries()) {
      const remaining = lines.length - lineIndex;
      if (y + step > bottom || (remaining === 2 && y + step * 2 > bottom)) nextPage();
      page.lines.push({ line, attributes:{
        x:margin + (lineIndex === 0 ? 0 : block.indent),
        y:height - y - (step - size) / 2 - size * 0.86, size, font, color,
      } });
      y += step;
    }
    if (block.rule) {
      const baseline = height - y;
      page.rules.push({ start:{x:margin, y:baseline}, end:{x:width - margin, y:baseline}, thickness, color:ink(block.rule) });
    }
    y += block.after;
  }
  return pages;
}

function fitPages(layout, regular, bold) {
  const original = paginate(layout, regular, bold);
  if (layout.kind !== 'resume' || original.length !== 3 || layout.size <= 10) return original;
  // Try trimming whitespace first. Only change a template when every line
  // actually fits in two pages. Longer resumes keep their natural layout.
  for (const fit of [
    { margin:42, size:11, leading:1.16, spacing:0.75 },
    { margin:38, size:10.5, leading:1.13, spacing:0.65 },
    { margin:37.44, size:10, leading:1.1, spacing:0.5 },
  ]) {
    const pages = paginate({ ...layout, ...fit }, regular, bold);
    if (pages.length <= 2) return pages;
  }
  return original;
}

async function writePdf(layout) {
  const doc = await PDFDocument.create();
  doc.setCreator('AspirantsForYou');
  doc.setProducer('AspirantsForYou');
  doc.registerFontkit(fontkit);
  const [regular, bold] = await Promise.all((await fontFiles()).map(bytes => embed(doc, bytes)));
  for (const { lines, rules } of fitPages(layout, regular, bold)) {
    const page = doc.addPage([width, height]);
    for (const { line, attributes } of lines) page.drawText(line, attributes);
    for (const rule of rules) page.drawLine(rule);
  }
  return new Blob([await doc.save()], { type:'application/pdf' });
}

export async function renderPdf(layout) {
  try { return await writePdf(layout); }
  catch (error) {
    if (error instanceof LayoutError) throw error;
    throw new Error('Could not create the PDF on this device. Try the DOCX download.');
  }
}
