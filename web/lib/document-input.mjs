// These messages cross the extension and website UI boundary. Parser errors,
// including document contents and filenames, must never be passed through.
class ImportError extends Error {}
const tooLong = 'This resume contains too much text. Keep it within 100,000 characters and 2,000 lines.';
const unreadable = 'No readable text was found. Scanned PDFs require a text layer. Paste the resume text instead.';

const onlyBullets = /^[•●▪◦‣·➢►\uF0A7\uF0B7\s]+$/u;
const startsBullet = /^(?:[•●▪◦‣·➢►\uF0A7\uF0B7]|[-–—*]\s)/u;
const section = /^(?:(?:professional |work |career |technical |core )?(?:experience|summary|profile|skills)|employment history|education(?: and training)?|certifications|(?:(?:selected|personal|side|technical|key|software|engineering|ai|data|open[- ]source|academic|relevant)(?: (?:&|and))? ){0,3}projects|achievements|volunteering|languages|expériences? professionnelles?|formation|compétences(?: techniques)?|langues|projets)\s*:?$/i;

// PDF producers sometimes draw a marker separately from its text. Rejoin a
// detached marker once, never across a blank, heading or already marked line.
// Keep 1-based references so review can still point to the original evidence.
export function cleanResumeLines(source) {
  const lines = [], refs = [];
  let marker = null;
  for (const [index, original] of source.entries()) {
    const value = original.trim();
    if (value && onlyBullets.test(value)) {
      // A batch of drawing glyphs has no reliable association with the
      // following text (which can even be a page header or candidate name).
      marker = { line:index + 1, glyph:value[0], grouped:marker !== null || value.length > 1 };
      continue;
    }
    const attach = marker && !marker.grouped && value && !startsBullet.test(value) && !section.test(value)
      && !/^(?:[\p{Lu} /&-]{3,48}|.*:)$|@|https?:\/\/|\b(?:19|20)\d{2}\s*[-–—]/u.test(value);
    const line = attach ? marker.glyph + ' ' + original.trimStart() : original;
    // Word's Symbol font often emits a private-use glyph for the list marker.
    lines.push(line.replace(/^(\s*)[\uF0A7\uF0B7‣➢►]/u, '$1•'));
    refs.push(attach ? [marker.line, index + 1] : [index + 1]);
    marker = null;
  }
  return { lines, refs };
}

export function cleanResumeBullets(text) {
  return cleanResumeLines(text.split(/\r\n?|\n/)).lines.join('\n');
}

export function validateResumeText(raw) {
  const text = raw.replace(/\r\n?/g, '\n').trim();
  if (text.length > 100_000 || text.split('\n').length > 2_000) throw new ImportError(tooLong);
  if (!/[\p{L}\p{N}]/u.test(text)) throw new ImportError(unreadable);
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069\uFFFD-\uFFFF\p{Cs}]/u.test(text)) {
    throw new ImportError('Some characters could not be read safely. Save as UTF-8 plain text or paste a clean copy.');
  }
  return cleanResumeBullets(text).trim();
}

export function decodeText(bytes) {
  try {
    const encoding = bytes[0] === 255 && bytes[1] === 254 ? 'utf-16le'
      : bytes[0] === 254 && bytes[1] === 255 ? 'utf-16be' : 'utf-8';
    return new TextDecoder(encoding, { fatal:true }).decode(bytes);
  } catch { throw new ImportError('Unreadable text encoding. Save as UTF-8 plain text or paste the resume.'); }
}

export async function wordXml(bytes) {
  const files = { 'word/document.xml':[1_200_000,500_000], 'word/_rels/document.xml.rels':[200_000,100_000] };
  const sizes = {};
  let count = 0;
  try {
    const { unzipSync } = await import('fflate');
    const archive = unzipSync(bytes, { filter(entry) {
      if (++count > 180) throw new ImportError('This Word archive contains too many entries.');
      if (!Object.hasOwn(files, entry.name)) return false;
      const [full, packed] = files[entry.name];
      if (sizes[entry.name] !== undefined || !entry.originalSize || entry.originalSize > full || entry.size > packed) {
        throw new ImportError('This Word archive exceeds document limits.');
      }
      sizes[entry.name] = entry.originalSize;
      return true;
    } });
    const body = archive['word/document.xml'];
    if (!body || body.length !== sizes['word/document.xml']) throw new ImportError('The Word file has no readable document.');
    const xml = decodeText(body);
    if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new ImportError('The Word document contains unsupported XML declarations.');
    const links = archive['word/_rels/document.xml.rels'];
    return links ? linkedWords(xml, decodeText(links)) : xml;
  } catch (error) {
    if (error instanceof ImportError) throw error;
    throw new ImportError('This file could not be opened as a Word document. Choose a valid DOCX file.');
  }
}

// Collect each printed line with its position. Positions decide only whether two
// printed lines belong together. They never reorder or remove any text.
function addItem(line, item) {
  line.text += item.str + (item.hasEOL ? '' : ' ');
  if (!item.str.trim()) return;
  const [a, b, , , x, y] = item.transform ?? [];
  if (!(a > 0) || b || ![x, y, item.width, item.height].every(Number.isFinite)) { line.unknown = true; return; }
  if (line.x === undefined) Object.assign(line, { x, y, size:item.height, font:item.fontName, first:item });
  else if (onlyBullets.test(line.first.str) && line.textX === undefined) line.textX = x;
  line.right = x + item.width;
  line.lastFont = item.fontName;
}

function continues(previous, line, right) {
  if (previous.unknown || line.unknown || previous.x === undefined || line.x === undefined) return false;
  const gap = previous.y - line.y, text = line.text.trim(), before = previous.text.trim();
  if (!(gap > 0 && gap <= line.size * 1.5) || Math.abs(previous.size - line.size) > 0.6 ||
      startsBullet.test(text) || section.test(text) || previous.length + text.length > 1_200) return false;
  // A wrapped list item hangs below its own text, to the right of its marker.
  if (previous.list) return line.x - previous.list.marker >= 4 && Math.abs(line.x - previous.list.text) <= 6;
  // Elsewhere, require a full line that had no room for the next word.
  if (Math.abs(previous.x - line.x) > 1 || previous.lastFont !== line.font || section.test(before) ||
      /[.!?:]$|@|https?:\/\//.test(before) || /@|https?:\/\//.test(text)) return false;
  const word = line.first.str.trimStart().split(/\s/, 1)[0];
  return previous.right + line.size * 0.28 + line.first.width * word.length / line.first.str.length > right;
}

function joinWrapped(lines) {
  const right = Math.max(...lines.map(line => line.right ?? 0));
  const result = [];
  for (const line of lines) {
    const previous = result.at(-1);
    line.length = line.text.length;
    if (previous && continues(previous, line, right)) {
      const before = previous.text.trimEnd(), text = line.text.trim();
      const hyphen = /\p{L}[-\u00ad]$/u.test(before) && /^\p{Ll}/u.test(text);
      previous.text = (hyphen ? before.replace(/\u00ad$/, '') : before + ' ') + text;
      Object.assign(previous, { y:line.y, right:line.right, lastFont:line.lastFont, length:previous.text.length });
      continue;
    }
    const marked = line.first?.str.match(startsBullet) && line.first.str.match(/^\S\s+(?=\S)/u)?.[0];
    if (line.textX !== undefined) line.list = { marker:line.x, text:line.textX };
    else if (marked && !line.unknown) line.list = { marker:line.x, text:line.x + line.first.width * marked.length / line.first.str.length };
    result.push(line);
  }
  return result.map(line => line.text.trimEnd()).join('\n').trim();
}

// "LinkedIn" is useless in an exported resume without its address. Replace a
// bare label only with the web address already attached to it in the document.
const linkHosts = { linkedin:/(?:^|\.)linkedin\.com$/, github:/(?:^|\.)github\.com$/, portfolio:/./, website:/./ };
function addressFor(text, link) {
  const label = text.trim().toLowerCase();
  if (!Object.hasOwn(linkHosts, label) || !URL.canParse(link)) return '';
  const url = new URL(link);
  const address = (url.hostname.replace(/^www\./, '') + url.pathname).replace(/\/$/, '');
  return /^https?:$/.test(url.protocol) && !url.username && !url.password && !url.port &&
    linkHosts[label].test(url.hostname) && /^[\w./~%-]{4,120}$/.test(address) ? address : '';
}

// Word keeps link addresses in a separate part, keyed by relationship id.
function linkedWords(xml, relationships) {
  const attribute = (tag, name) => tag.match(new RegExp('\\s' + name + '="([^"]*)"'))?.[1] ?? '';
  const targets = new Map([...relationships.matchAll(/<Relationship\s[^>]*>/g)]
    .filter(([tag]) => /\/hyperlink$/.test(attribute(tag, 'Type')))
    .map(([tag]) => [attribute(tag, 'Id'), attribute(tag, 'Target').replaceAll('&amp;', '&')]));
  const words = /(<w:t(?:\s[^>]*)?>)([^<]*)(<\/w:t>)/g;
  return xml.replace(/(<w:hyperlink\s[^>]*>)((?:(?!<w:hyperlink\s)[^])*?)<\/w:hyperlink>/g, (whole, open, body) => {
    const address = addressFor([...body.matchAll(words)].map(match => match[2]).join(''), targets.get(attribute(open, 'r:id')) ?? '');
    let first = true;
    return address ? open + body.replace(words, (_, start, text, end) => {
      const value = first ? address : ''; first = false; return start + value + end;
    }) + '</w:hyperlink>' : whole;
  });
}

// "LinkedIn | GitHub" can be one run of text. Give each label the address of
// the only link on that line with the same host.
function linkedLabels(item, links, x, y) {
  const near = links.filter(({ rect }) => rect[2] >= x && rect[0] <= x + item.width && y + item.height / 2 >= rect[1] && y <= rect[3]);
  if (!near.length) return item;
  const str = item.str.replace(/(?<![\w./-])(linkedin|github)(?![\w./-])/gi, label => {
    const found = new Set(near.map(link => addressFor(label, link.url)).filter(Boolean));
    return found.size === 1 ? [...found][0] : label;
  });
  return str === item.str ? item : { ...item, str };
}

function linkedAddress(item, links) {
  const [, , , , x, y] = item.transform ?? [];
  if (Number.isFinite(x) && Number.isFinite(y) && /\b(?:linkedin|github)\b/i.test(item.str) &&
    !Object.hasOwn(linkHosts, item.str.trim().toLowerCase())) return linkedLabels(item, links, x, y);
  if (!Object.hasOwn(linkHosts, item.str.trim().toLowerCase()) || !Number.isFinite(x) || !Number.isFinite(y)) return item;
  const middle = x + item.width / 2, matches = links.filter(({ rect }) =>
    middle >= rect[0] && middle <= rect[2] && y + item.height / 2 >= rect[1] && y <= rect[3]);
  const address = matches.length === 1 ? addressFor(item.str, matches[0].url) : '';
  return address ? { ...item, str:address } : item;
}

async function pages(task) {
  const pdf = await task.promise;
  if (pdf.numPages > 40) throw new ImportError('Choose a PDF of up to 40 pages.');
  const result = [];
  let length = 0;
  for (let index = 1; index <= pdf.numPages; index++) {
    const page = await pdf.getPage(index);
    const links = index === 1 ? (await page.getAnnotations?.().catch(() => []) ?? [])
      .filter(row => row.subtype === 'Link' && typeof row.url === 'string' && row.rect?.length === 4) : [];
    const reader = page.streamTextContent().getReader();
    const lines = [{ text:'' }];
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        for (const item of value.items) {
          if (typeof item.str !== 'string') continue;
          const linked = linkedAddress(item, links);
          length += linked.str.length + 1;
          if (length > 100_000) throw new ImportError(tooLong);
          addItem(lines.at(-1), linked);
          if (item.hasEOL) lines.push({ text:'' });
        }
      }
    } finally { reader.releaseLock(); page.cleanup(); }
    const text = joinWrapped(lines);
    if (!/[\p{L}\p{N}]/u.test(text)) {
      throw new ImportError(pdf.numPages === 1 ? unreadable :
        'A PDF page has no readable text. Remove blank pages or add a text layer to scans, then retry. You can also paste the complete resume.');
    }
    result.push(text);
  }
  return validateResumeText(result.join('\n'));
}

export async function pdfText(bytes, pdfjs) {
  let task, timer;
  try {
    task = pdfjs.getDocument({
      data:bytes, useSystemFonts:false, useWasm:false, disableFontFace:true,
      useWorkerFetch:false, stopAtErrors:true, verbosity:0,
    });
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new ImportError('PDF reading timed out. Try a smaller file or paste the resume.')), 20_000);
    });
    return await Promise.race([pages(task), timeout]);
  } catch (error) {
    if (error instanceof ImportError) throw error;
    if (error?.name === 'PasswordException') throw new ImportError('This PDF is password-protected. Choose an unlocked copy or paste the text.');
    throw new ImportError('This file could not be opened as a PDF. Choose a valid PDF file or paste the text.');
  } finally {
    clearTimeout(timer);
    try { await task?.destroy(); } catch { /* The PDF worker may already have stopped. */ }
  }
}
