// Job boards can label the hours as full-time even for a contract. For a
// single-choice filter prefer an explicit agreement over a schedule, and
// leave alternative arrangements in Any type. Never scan for bare keywords
// such as "contract" in duties, skills or the employer's business description.
const alternatives = /\b(?:full[ -]?time|part[ -]?time|contract(?:or)?|freelance|permanent)\s*(?:or|\/)\s*(?:full[ -]?time|part[ -]?time|contract(?:or)?|freelance|permanent)\b/i;
const typeStatement = /\b(?:employment (?:type|status)|job (?:type|status)|position type|engagement type|contract type|type of employment)\s*[:–—-]\s*([^\n.;]{1,110})/gi;
const duration = /\b\d+[- ](?:months?|weeks?|years?)\s+(?:fixed[ -]term\s+)?contract\b/i;
const contractRole = /\b(?:this (?:is|role is|position is) (?:an? )?|we are hiring (?:an? )?)(?:full[ -]?time[ ,]+)?(?:independent contractor|contract(?:or)?|fixed[ -]term)\s+(?:position|role|opportunity|engagement|job)\b/i;
const contractTitle = /(?:^|[([|,:–—-]\s*)(?:full[ -]?time[ ,]+)?(?:contract(?:or)?|fixed[ -]term)(?=$|\s*[\]),|:–—-]|\s+\d)|\b(?:independent contractor|contract[ -]to[ -]hire)\b|\bcontractor$/i;

function structuredType(value) {
  const type = typeof value === 'string' ? value.trim().toLowerCase().replace(/[ _]+/g, '-') : '';
  if (type === 'parttime') return 'part-time';
  if (type === 'fulltime') return 'full-time';
  if (type === 'contractor' || type === 'fixed-term') return 'contract';
  return type;
}

export function employmentType(job) {
  const declared = Array.isArray(job.type) ? job.type.slice(0,12) : [job.type];
  const types = new Set(declared.map(structuredType).filter(Boolean));
  const title = typeof job.title === 'string' ? job.title.trim() : '';
  const body = typeof job.description === 'string' ? job.description.slice(0,60000) : '';
  if (/\b(?:your preferred form of contract|(?:we offer|we are open to|this (?:role|position) (?:is|can be)) (?:both |either )?(?:full[ -]?time|permanent) (?:or|and) contract(?:or)?\b)/i.test(body)) return 'mixed';
  if (types.has('mixed') || declared.some(value=>typeof value==='string' && alternatives.test(value)) || alternatives.test(title)) return 'mixed';
  for (const [, value] of body.matchAll(typeStatement)) {
    if (alternatives.test(value)) return 'mixed';
    if (/^(?:full[ -]?time[ ,]+)?(?:contract(?:or)?|independent contractor|fixed[ -]term)\b/i.test(value)) types.add('contract');
    const kind = value.match(/^(temporary|freelance|part[ -]?time)\b/i);
    if (kind) types.add(structuredType(kind[1]));
  }
  if (/^(?:fixed[ -]term|contract(?:or)?)\s+(?:(?:senior|lead|junior)\s+)?(?:qa|sdet|software|devops|data|quality|test|developer|engineer|designer)\b/i.test(title)
    || contractTitle.test(title) || duration.test(title) || contractRole.test(body)
    || /\b(?:this (?:is|role is|position is) (?:an? )?|duration:\s*)\d+[- ](?:months?|weeks?|years?)\s+contract\b/i.test(body)) return 'contract';
  if (/(?:^|[(|,:–—-]\s*)(?:temporary|temp)\b/i.test(title)) return 'temporary';
  if (!types.has('contract') && /(?:^|[(|,:–—-]\s*)freelance\b/i.test(title)) return 'freelance';
  // Non-standard engagement types take precedence over a generic hours tag.
  for (const type of ['contract','freelance','temporary','internship']) if (types.has(type)) return type;
  if (types.has('full-time') && types.has('part-time')) return 'mixed';
  if (types.has('full-time')) return 'full-time';
  if (types.has('part-time')) return 'part-time';
  return types.values().next().value ?? '';
}

export function employmentLabel(type) {
  return type === 'mixed' ? 'Multiple employment types' : type ? type.charAt(0).toUpperCase()+type.slice(1) : '';
}
