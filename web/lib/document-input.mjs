// These messages cross the extension and website UI boundary. Parser errors,
// including document contents and filenames, must never be passed through.
class ImportError extends Error {}
const tooLong = 'This resume contains too much text. Keep it within 100,000 characters and 2,000 lines.';
const unreadable = 'No readable text was found. Scanned PDFs require a text layer. Paste the resume text instead.';

const onlyBullets = /^[•●▪◦‣·➢►\uF0A7\uF0B7\s]+$/u;
const startsBullet = /^(?:[•●▪◦‣·➢►\uF0A7\uF0B7]|[-–—*]\s)/u;
const section = /^(?:(?:professional |work |career |technical |core )?(?:experience|summary|profile|skills)|employment history|education(?: and training)?|certifications|(?:selected |personal )?projects|achievements|volunteering|languages|expériences? professionnelles?|formation|compétences(?: techniques)?|langues|projets)\s*:?$/i;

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
  let count = 0, expected;
  try {
    const { unzipSync } = await import('fflate');
    const archive = unzipSync(bytes, { filter(entry) {
      if (++count > 180) throw new ImportError('This Word archive contains too many entries.');
      if (entry.name !== 'word/document.xml') return false;
      if (expected !== undefined || !entry.originalSize || entry.originalSize > 1_200_000 || entry.size > 500_000) {
        throw new ImportError('This Word archive exceeds document limits.');
      }
      expected = entry.originalSize;
      return true;
    } });
    const body = archive['word/document.xml'];
    if (!body || body.length !== expected) throw new ImportError('The Word file has no readable document.');
    const xml = decodeText(body);
    if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new ImportError('The Word document contains unsupported XML declarations.');
    return xml;
  } catch (error) {
    if (error instanceof ImportError) throw error;
    throw new ImportError('This file could not be opened as a Word document. Choose a valid DOCX file.');
  }
}

async function pages(task) {
  const pdf = await task.promise;
  if (pdf.numPages > 40) throw new ImportError('Choose a PDF of up to 40 pages.');
  const result = [];
  let length = 0;
  for (let index = 1; index <= pdf.numPages; index++) {
    const page = await pdf.getPage(index);
    const reader = page.streamTextContent().getReader();
    const parts = [];
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        for (const item of value.items) {
          if (typeof item.str !== 'string') continue;
          const part = item.str + (item.hasEOL ? '\n' : ' ');
          length += part.length;
          if (length > 100_000) throw new ImportError(tooLong);
          parts.push(part);
        }
      }
    } finally { reader.releaseLock(); page.cleanup(); }
    const text = parts.join('').split('\n').map(line => line.trimEnd()).join('\n').trim();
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
