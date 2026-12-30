const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const strings = (value, keys) => keys.every(key => typeof value[key] === 'string');
const job = value => object(value) && strings(value, ['id','title','company','location','source'])
  && ['description','applyUrl','posted','verified','salaryText','type','level','industry','detailPath','search','workplace','remoteEligibility','relocation','expiresAt','availability'].every(key => value[key] === undefined || typeof value[key] === 'string')
  && (value.countries === undefined || Array.isArray(value.countries) && value.countries.every(country => typeof country === 'string'))
  && object(value.sponsorship)
  && (value.sponsorship.evidence === undefined || typeof value.sponsorship.evidence === 'string') && ['available','conditional','unavailable','unknown'].includes(value.sponsorship.status)
  && (value.skills === undefined || Array.isArray(value.skills) && value.skills.every(skill => typeof skill === 'string'));
const records = {
  saved: job,
  recent: job,
  resumes: value => object(value) && strings(value, ['id','name','text']),
  tracker: value => object(value) && strings(value, ['id','title','company','status'])
    && ['country','url','resume','date','interview','followup','notes','score','sponsorship','recruiter','offer',
      'source','salary','method','failureReason','nextAction','receipt'].every(key => value[key] === undefined || typeof value[key] === 'string'),
};

export function validateLocal(key, value, fallback) {
  if (Object.hasOwn(records, key)) return Array.isArray(value) ? value.filter(records[key]) : fallback;
  if (key === 'defaultResumeId') return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value) ? value : fallback;
  if (key === 'theme') return ['light','dark'].includes(value) ? value : fallback;
  if (key === 'profile') return object(value) ? Object.fromEntries(Object.entries(value).filter(([, item]) => typeof item === 'string')) : fallback;
  return value ?? fallback;
}

export function readLocal(key, fallback) {
  try {
    return validateLocal(key, JSON.parse(localStorage.getItem('careerkit:' + key) ?? 'null'), fallback);
  } catch {
    return fallback;
  }
}

export function saveLocal(key, value) {
  try {
    localStorage.setItem('careerkit:' + key, JSON.stringify(value));
  } catch {
    return false;
  }
  // Deleting an old version in Apply must also forget its selection on Jobs.
  if (key === 'resumes' && Array.isArray(value)) {
    const preferred = readLocal('defaultResumeId','');
    if (preferred && !value.some(item=>item?.id===preferred)) {
      try { localStorage.removeItem('careerkit:defaultResumeId'); }
      catch { /* A stale preference cannot select a missing version. */ }
    }
  }
  return true;
}

// Only the tab that initiated a receipt check holds its lookup proof. Drop
// expired or orphaned entries even when Tracker itself is never reopened.
// Availability is independently checked at the point of each lookup.
export function pruneReceiptChecks(now=Date.now(),storage) {
  const prefix='careerkit:receipt-check:';
  try {
    const tab=storage??globalThis.sessionStorage;
    const keys=Object.keys(tab).filter(key=>key.startsWith(prefix));
    if (!keys.length) return;
    const pending=new Map(readLocal('tracker',[]).filter(row=>
      row.method==='Employer intake' && row.status==='Submission unverified' && !row.receipt &&
      row.pack && !row.pack.confirmation && row.url===row.pack.sourceUrl).map(row=>[row.id,row.url]));
    for (const key of keys) {
      let data;
      try { data=JSON.parse(tab.getItem(key)); } catch { /* discard unreadable entry */ }
      const id=key.slice(prefix.length);
      if (!pending.has(id) || !Number.isSafeInteger(data?.until) || data.until<=now ||
          data.until>now+86400000 || data.url!==pending.get(id)) tab.removeItem(key);
    }
  } catch { /* A storage block also prevents reading any proof. */ }
}

export function clearCareerKit() {
  for (const storage of [localStorage, sessionStorage]) {
    for (const key of Object.keys(storage)) if (key.startsWith('careerkit:')) storage.removeItem(key);
  }
}

export function download(name, content, mime) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const anchor = document.createElement('a');
  anchor.download = name;
  anchor.href = url;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function csvCell(input) {
  const value = String(input ?? '');
  const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/u.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}
