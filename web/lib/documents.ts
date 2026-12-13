import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

export async function extractResume(file: File) {
  if (!file.size || file.size > 5_000_000) throw new Error('Choose a file between 1 byte and 5 MB.');
  const extension = file.name.toLowerCase().split('.').pop();
  let text = '';
  if (extension === 'txt') text = await file.text();
  else if (extension === 'docx') {
    const { unzipSync } = await import('fflate');
    const bytes = new Uint8Array(await file.arrayBuffer());
    let entries = 0;
    let documentCount = 0;
    let contents: ReturnType<typeof unzipSync>;
    try {
      contents = unzipSync(bytes, { filter(entry) {
      if (++entries > 180) throw new Error('This Word archive contains too many entries.');
      if (entry.name !== 'word/document.xml') return false;
      if (++documentCount !== 1 || entry.originalSize > 1_200_000 || entry.size > 500_000) throw new Error('This Word archive exceeds document limits.');
      return true;
      } });
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('This Word archive')) throw error;
      throw new Error('This file could not be opened as a Word document. Choose a valid DOCX file.');
    }
    const document = contents['word/document.xml'];
    if (!document || document.length > 1_200_000) throw new Error('The Word file has no readable document.');
    const xml = new TextDecoder().decode(document);
    if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('The Word document contains unsupported XML declarations.');
    const parsed = new DOMParser().parseFromString(xml, 'application/xml');
    if (parsed.querySelector('parsererror')) throw new Error('The Word document XML is malformed.');
    const word = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    text = [...parsed.getElementsByTagNameNS(word, 'p')].map(p => [...p.getElementsByTagNameNS(word, 't')].map(t => t.textContent).join('')).join('\n');
  } else if (extension === 'pdf') {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    const task = pdfjs.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
      useSystemFonts: false, useWasm: false, disableFontFace: true, stopAtErrors: true,
    });
    try {
      const pdf = await task.promise;
      if (pdf.numPages > 40) throw new Error('Choose a PDF of up to 40 pages.');
      for (let index = 1; index <= pdf.numPages; index++) {
        const page = await pdf.getPage(index);
        const content = await page.getTextContent();
        text += content.items.map(item => 'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '').join('') + '\n';
        page.cleanup();
        if (text.length > 100_000) throw new Error('This resume contains too much text.');
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'InvalidPDFException') {
        throw new Error('This file could not be opened as a PDF. Choose a valid PDF file.');
      }
      throw error;
    } finally {
      await task.destroy();
    }
  } else throw new Error('Choose a PDF, DOCX, or plain-text file.');
  if (!text.trim()) throw new Error('No readable text was found. Scanned PDFs require a text layer.');
  if (text.length > 100_000) throw new Error('This resume contains too much text.');
  return text.trim();
}

export async function exportDocx(text: string) {
  const { Document, Packer, Paragraph } = await import('docx');
  return Packer.toBlob(new Document({ sections: [{ children: text.split('\n').map(line => new Paragraph(line)) }] }));
}

export { exportApplicationDocx } from './application.mjs';
