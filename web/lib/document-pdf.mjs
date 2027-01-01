import { PDFDocument, PDFString, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { LayoutError, fitLayout, height, paginate, width } from './page-fit.mjs';

// Read only these two trusted, bundled fonts. No remote fonts, user-provided
// font bytes, HTML renderer, canvas or external content enter the PDF.
// Only addresses printed in the reviewed text become links.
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

async function writePdf(layout) {
  const doc = await PDFDocument.create();
  doc.setCreator('AspirantsForYou');
  doc.setProducer('AspirantsForYou');
  doc.registerFontkit(fontkit);
  const [regular, bold] = await Promise.all((await fontFiles()).map(bytes => embed(doc, bytes)));
  for (const { lines, rules } of paginate(fitLayout(layout, regular, bold), regular, bold)) {
    const page = doc.addPage([width, height]);
    for (const { line, attributes, links } of lines) {
      page.drawText(line, { ...attributes, color:ink(attributes.color) });
      const { x, y, size } = attributes;
      for (const { url, from, to } of links) page.node.addAnnot(doc.context.register(doc.context.obj({
        Type:'Annot', Subtype:'Link', Rect:[x + from, y - size * 0.25, x + to, y + size * 0.9], Border:[0, 0, 0],
        A:{ Type:'Action', S:'URI', URI:PDFString.of(url) },
      })));
    }
    for (const rule of rules) page.drawLine({ ...rule, color:ink(rule.color) });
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
