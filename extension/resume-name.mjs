// Some upload providers replace the original file name with a random ID.
// Keep reviewed packet values intact for exact receipt matching. The suffix
// is useful internally but gives the applicant no help choosing a document.
const uploadId = /^(?:upload[-_][a-f\d-]{8,}|[a-f\d]{32,}|[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12})(?:\.(?:pdf|docx|txt))?$/i;
export function resumeLabel(name, fallback = 'Imported resume') {
  const label = typeof name === 'string'
    ? name.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, '').trim().replace(/ · [a-f\d]{8}$/i, '')
    : '';
  return label && !uploadId.test(label) ? label : fallback;
}

// Older saved versions may have only a generated file name. Distinguish
// them in pickers without rewriting stored IDs, names or backups.
export function savedResumeLabel(version, versions) {
  const name = resumeLabel(version.name);
  if (name !== 'Imported resume') return name;
  const index = versions.findIndex(item => item.id === version.id);
  const number = index >= 0 && versions.length > 1 ? ' ' + (index + 1) : '';
  const suffix = ['pdf','docx','txt'].includes(version.type) ? '.' + version.type : '';
  return name + number + suffix;
}
