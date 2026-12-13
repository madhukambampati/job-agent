import { validateApplication } from './validation.mjs';
export { validateApplication };
export const resumeTypes = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain',
};

// Packets contain only plain text. Never interpret job data as markup, links,
// file paths, form instructions, approved origins or profile overrides.
export async function readApplication(file) {
  if (!file.size || file.size > 700_000) throw new Error('Choose a CareerKit application JSON file up to 700 KB.');
  let data;
  try { data = JSON.parse(await file.text()); } catch {}
  return validateApplication(data);
}

export async function documentAttachment(text, kind) {
  const { exportApplicationDocx } = await import('./generated/kit.js');
  const blob = await exportApplicationDocx(text, kind);
  if (blob.size > 1_000_000) throw new Error('Document exceeds attachment limits. Attach your reviewed file manually.');
  let binary = '';
  const bytes = new Uint8Array(await blob.arrayBuffer());
  for (let offset = 0; offset < bytes.length; offset += 8192) binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  return { type:'docx', name:kind === 'resume' ? 'Resume.docx' : 'Cover-Letter.docx', bytes:btoa(binary) };
}
