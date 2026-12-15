import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { decodeText, pdfText, validateResumeText, wordXml } from './document-input.mjs';
import { renderApplicationDocx } from './document-layout.mjs';

function wordText(xml:string) {
  const parsed = new DOMParser().parseFromString(xml, 'application/xml');
  const word = parsed.documentElement.namespaceURI;
  if (parsed.querySelector('parsererror') || parsed.documentElement.localName !== 'document' ||
    !['http://schemas.openxmlformats.org/wordprocessingml/2006/main','http://purl.oclc.org/ooxml/wordprocessingml/main'].includes(word ?? '')) {
    throw new Error('The Word document XML is malformed.');
  }
  // Visit runs once in document order, including explicit breaks. Reading
  // each paragraph's descendants separately duplicates nested text boxes.
  const parts:string[] = [];
  for (const node of parsed.getElementsByTagNameNS(word, '*')) {
    if (node.localName === 't') {
      if (node.childElementCount) throw new Error('The Word file contains malformed text.');
      parts.push(node.textContent ?? '');
    } else if (['p','br','cr'].includes(node.localName)) parts.push('\n');
    else if (node.localName === 'tab') parts.push('\t');
  }
  return parts.join('');
}

export async function extractResume(file:File) {
  if (!file.size || file.size > 5_000_000) throw new Error('Choose a file between 1 byte and 5 MB.');
  const extension = file.name.toLowerCase().split('.').pop();
  if (!extension || !['txt','docx','pdf'].includes(extension)) throw new Error('Choose a PDF, DOCX, or plain-text file.');
  let bytes:Uint8Array;
  try { bytes = new Uint8Array(await file.arrayBuffer()); }
  catch { throw new Error('This file could not be read on this device. Select it again or paste the text.'); }
  if (bytes.length !== file.size) throw new Error('Only part of the file could be read. Choose a complete copy.');
  let text:string;
  if (extension === 'txt') text = decodeText(bytes);
  else if (extension === 'docx') text = wordText(await wordXml(bytes));
  else {
    const pdfjs = await import('pdfjs-dist').catch(() => {
      throw new Error('The local PDF reader could not load. Refresh the site or paste the text.');
    });
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    text = await pdfText(bytes, pdfjs);
  }
  return validateResumeText(text);
}

export async function exportDocx(text:string) {
  return renderApplicationDocx(text);
}

export { exportApplicationDocx } from './application.mjs';
