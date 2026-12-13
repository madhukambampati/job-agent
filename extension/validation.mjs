export function validateApplication(data) {
  const invalid = new Error('Use a reviewed application exported from CareerKit.');
  const shape = { title: 240, company: 240, sourceUrl: 2048, resumeText: 100_000, letterText: 12_000 };
  if (data?.version !== 1 || data.kind !== 'careerkit-application' || Object.keys(data).length !== 7) throw invalid;
  for (const [key, max] of Object.entries(shape)) {
    const text = data[key];
    if (typeof text !== 'string' || !text.trim() || text.length > max ||
        /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069\ufffe\uffff\p{Cs}]/u.test(text)) throw invalid;
    if (key.endsWith('Text') ? text.split(/\r\n?|\n/).length > 2000 : /[\r\n\t]/.test(text)) throw invalid;
  }
  let source;
  try { source = new URL(data.sourceUrl); } catch { throw invalid; }
  if (source.protocol !== 'https:' || source.port || source.username || source.password) throw invalid;
  return { title: data.title, company: data.company, source: source.origin, resumeText: data.resumeText, letterText: data.letterText };
}
