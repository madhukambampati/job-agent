export class LayoutError extends Error {}
export const width = 612, height = 792;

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

export function paginate({ rows, margin, size, leading, color, thickness, spacing = 1 }, regular, bold, reserve = 0) {
  const blocks = rows.map(row => {
    const face = row.bold ? bold : regular;
    const pointSize = row.size ?? size;
    const lines = wrap({ ...row, size:pointSize }, face, width - 2 * margin);
    return { ...row, lines, font:face.font, measure:face.measure, step:pointSize * leading, size:pointSize, color:row.color ?? color,
      before:row.before * spacing, after:row.after * spacing };
  });
  const bottom = height - margin - reserve;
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
      }, links:(block.links ?? []).flatMap(link => {
        // An address split over two lines stays plain text.
        const at = line.indexOf(link.text);
        if (at < 0) return [];
        const measure = text => [...text].reduce((sum, ch) => sum + size * block.measure(ch), 0);
        return [{ url:link.url, from:measure(line.slice(0, at)), to:measure(line.slice(0, at + link.text.length)) }];
      }) });
      y += step;
    }
    if (block.rule) {
      const baseline = height - y;
      page.rules.push({ start:{x:margin, y:baseline}, end:{x:width - margin, y:baseline}, thickness, color:block.rule });
    }
    y += block.after;
  }
  return pages;
}

// Return the layout itself, so PDF and Word files use the same measurements.
export function fitLayout(layout, regular, bold, reserve = 0) {
  if (layout.kind !== 'resume' || layout.size <= 10 || paginate(layout, regular, bold, reserve).length !== 3) return layout;
  // Try trimming whitespace first. Only change a template when every line
  // actually fits in two pages. Longer resumes keep their natural layout.
  for (const fit of [
    { margin:42, size:11, leading:1.16, spacing:0.75 },
    { margin:38, size:10.5, leading:1.13, spacing:0.65 },
    { margin:37.44, size:10, leading:1.1, spacing:0.5 },
  ]) {
    const fitted = { ...layout, ...fit };
    if (paginate(fitted, regular, bold, reserve).length <= 2) return fitted;
  }
  return layout;
}

// Printable ASCII advances for Arial and its metric-compatible equivalents, in
// thousandths of the type size. Word files need no embedded font to be measured.
const advances = [
  '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584',
  '278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584',
].map(row => row.split(' ').map(Number));
const other = { '•':350, '–':556, '—':1000, '’':222, '‘':222, '“':333, '”':333, '·':278, '…':1000 };
const [arial, arialBold] = advances.map(row => ({
  measure:ch => (row[ch.codePointAt(0) - 32] ?? other[ch] ?? (ch.codePointAt(0) < 0x2000 ? 667 : 1000)) / 1000,
}));

// Word breaks lines itself. Keep one line free on each page for small
// differences between word processors.
export function fitWordLayout(layout) {
  try { return fitLayout(layout, arial, arialBold, layout.size * layout.leading); }
  catch (error) { if (error instanceof LayoutError) return layout; throw error; }
}
