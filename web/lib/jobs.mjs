export const countries = new Map([
  ['worldwide', 'Worldwide'], ['canada', 'Canada'], ['united-states', 'United States'],
  ['united-kingdom', 'United Kingdom'], ['india', 'India'], ['malaysia', 'Malaysia'],
  ['germany', 'Germany'], ['australia', 'Australia'], ['south-africa', 'South Africa'],
  ['new-zealand', 'New Zealand'], ['singapore', 'Singapore'], ['switzerland', 'Switzerland'],
  ['united-arab-emirates', 'United Arab Emirates'], ['netherlands', 'Netherlands'],
  ['ireland', 'Ireland'], ['other', 'Other Countries'],
]);

export const sponsorshipLabels = {
  available: 'Explicitly available', conditional: 'Conditional', unavailable: 'Explicitly unavailable', unknown: 'Unknown',
};

const skills = ['JavaScript', 'TypeScript', 'Python', 'SQL', 'Java', 'C++', 'C#', 'React', 'Node.js', 'AWS', 'Azure', 'Docker', 'Kubernetes', 'Terraform', 'Git', 'Playwright', 'Selenium', 'Excel', 'Accounting', 'Customer service', 'Project management', 'Communication', 'Tableau', 'Power BI', 'Figma', 'Salesforce', 'Nursing', 'Data analysis'];
const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const hasTerm = (text, term) => new RegExp('(?:^|[^\\p{L}\\p{N}])' + escape(term) + '(?=$|[^\\p{L}\\p{N}])', 'iu').test(text);
export const detectSkills = text => skills.filter(skill => hasTerm(text, skill));

export function safeHttps(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port ? url.href : '';
  } catch {
    return '';
  }
}

export function classifySponsorship(text) {
  const topic = /(?:^|[.!?]\s+)sponsorship (?:may|might|can) be considered\b|visa sponsorship|sponsorship (?:may|might|can|will) [^.!?]{0,65}visa|sponsor(?:ship|ing)? (?:a |an |your |employment )?(?:visa|work permit|employment pass|h-?1b|skilled worker)|(?:visa|work permit|h-?1b|skilled worker|employment pass|s pass|blue card|work visa|accredited employer work visa) (?:support|sponsor(?:ship|ing)?)|lmia/i;
  const signals = {
    unavailable: /\b(?:no|cannot|can't|won't|unable to|will not|do not|does not|not available|not offered|without|not (?:provide|offer|sponsor|support))\b/i,
    conditional: /\b(?:may|might|case.by.case|depending|subject to|for eligible|potentially|considered|if eligible)\b/i,
    available: /\b(?:available|provided|offered|we (?:will|can) sponsor|we (?:offer|provide|support)|employer will (?:provide|sponsor))\b/i,
  };
  const matches = [];
  for (const sentence of text.split(/(?<=[.!?])\s+|\n+/)) {
    if (!topic.test(sentence) || /\?|questions? about/i.test(sentence)) continue;
    const status = Object.keys(signals).find(key => signals[key].test(sentence));
    if (status) matches.push({ status, evidence: sentence.trim().slice(0, 360) });
  }
  if (matches.some(item => item.status === 'unavailable') && matches.some(item => item.status === 'available')) {
    return { status: 'conditional', evidence: matches.map(item => item.evidence).join(' ').slice(0, 720) };
  }
  return matches.sort((a, b) => Object.keys(signals).indexOf(a.status) - Object.keys(signals).indexOf(b.status))[0] ?? { status: 'unknown' };
}

export function classifyLocation(location) {
  const result = [...countries].filter(([id, label]) => !['worldwide','other'].includes(id) && hasTerm(location, label)).map(([id]) => id);
  for (const [id, expression] of Object.entries({
    'united-states': /\b(?:USA|US only|California|New York|San Francisco|Seattle|Chicago)\b/i,
    'united-kingdom': /\b(?:UK|England|Scotland|Wales|London)\b/i,
    canada: /\b(?:Toronto|Montr[eé]al|Vancouver|Ontario|British Columbia)\b/i,
    germany: /\b(?:Berlin|Munich|Deutschland)\b/i,
    'united-arab-emirates': /\b(?:UAE|Dubai|Abu Dhabi)\b/i,
  })) if (expression.test(location) && (id !== 'united-kingdom' || !/London,?\s+(?:Ontario|ON)\b/i.test(location))) result.push(id);
  if (result.length) return [...new Set(result)];
  return ['other'];
}

export function matchesJob(job, filter) {
  const haystack = job.search ?? [job.title, job.company, job.location, job.industry, ...(job.skills ?? [])].join(' ').toLowerCase();
  return (filter.query ?? '').toLowerCase().trim().split(/\s+/).every(term => haystack.includes(term))
    && (!filter.workplace || job.workplace === filter.workplace)
    && (!filter.sponsorship || job.sponsorship.status === filter.sponsorship)
    && (!filter.type || job.type === filter.type)
    && (!filter.level || job.level === filter.level)
    && (!filter.location || job.location.toLowerCase().includes(filter.location.toLowerCase()))
    && (!filter.industry || (job.industry ?? '').toLowerCase().includes(filter.industry.toLowerCase()))
    && (!filter.since || Boolean(job.posted && job.posted >= filter.since))
    && (!filter.relocation || job.relocation === 'available')
    && (!filter.minSalary || Boolean(filter.currency && job.salary?.currency === filter.currency && job.salary?.interval === 'year' && job.salary.max >= Number(filter.minSalary)));
}
