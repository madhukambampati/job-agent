import {applyTarget} from './request.mjs';

// Jobs the owner already applied to, here or with another tool. The list stays in
// the owner's private service. It is never published and holds no contact details.
export const historyLimit = 4000;
const line = (value,max) => typeof value === 'string' && value.length <= max && !/[\p{Cc}\p{Cf}]/u.test(value);

const site = value => {
  if (typeof value !== 'string' || value.length > 2048 || !URL.canParse(value)) return null;
  const url = new URL(value);
  return url.protocol === 'https:' || url.protocol === 'http:' ? url : null;
};
// One employer posting can have several addresses. All of them give the same key.
export function historyKey(value) {
  const url = site(value);
  if (!url) return '';
  const {hostname,pathname,searchParams} = url;
  if (/^(?:job-)?boards(?:\.eu)?\.greenhouse\.io$/.test(hostname)) {
    const [,board,id] = pathname.match(/^\/([\w-]{1,80})\/jobs\/(\d{1,20})(?:\/|$)/) ?? [,searchParams.get('for') ?? '',searchParams.get('token') ?? ''];
    return /^[\w-]{1,80}$/.test(board) && /^\d{1,20}$/.test(id) ? 'greenhouse:' + board.toLowerCase() + ':' + id : '';
  }
  // Greenhouse numbers are unique, so an employer's own page needs no board name.
  const hosted = searchParams.get('gh_jid');
  if (hosted && /^\d{4,20}$/.test(hosted)) return 'greenhouse::' + hosted;
  const tenant = hostname.match(/^([a-z\d][a-z\d-]{0,62})\.wd\d{1,4}\.myworkdayjobs\.com$/)?.[1];
  if (tenant) { const id = pathname.match(/_([a-z\d-]{2,40})(?:\/apply(?:\/\w+)?)?\/?$/i)?.[1]; return id ? 'workday:' + tenant + ':' + id.toLowerCase() : ''; }
  return applyTarget(value.replace(/^http:/,'https:'))?.key ?? '';
}
// The same Workday requisition can be posted for a second location as "-1".
const posting = key => {
  const [provider,board = '',...rest] = key.split(':'), id = rest.join(':');
  if (provider === 'greenhouse') return 'greenhouse:' + id;
  return provider === 'workday' ? key.replace(/(\d{4,})-\d{1,2}$/,'$1') : provider + ':' + board + ':' + id;
};

const plain = value => value.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
const longer = [[/\bsr\b/g,'senior'],[/\bjr\b/g,'junior'],[/\bquality assurance\b/g,'qa'],[/\bsoftware (?:development|developer) engineer in test\b/g,'sdet']];
const place = /\b(?:remote|hybrid|on ?site|canada|contract|full time|permanent)\b/g;
export function titleWords(value) {
  let text = plain(value).replace(/[^\p{L}\p{N}+#]+/gu,' ');
  for (const [short,full] of longer) text = text.replace(short,full);
  const rest = text.replace(place,' ').replace(/\s+/g,' ').trim();
  return rest || text.trim();
}
export function companyNames(company, key = '') {
  const board = key.split(':')[1] ?? '';
  return new Set([company,board].flatMap(name => {
    const text = plain(name).trim().replace(/[\s,]+(?:inc|ltd|limited|corp|corporation|llc)\.?$/,'').replace(/\.(?:com|io|ai|ca|co)$/,'').replace(/[^\p{L}\p{N}]/gu,'');
    return text && text !== 'unknowncompany' ? [text] : [];
  }));
}

export const entryId = entry => entry.key ? posting(entry.key) : [...companyNames(entry.company)].join() + '|' + titleWords(entry.title);
export function historyEntry(input) {
  const {company = '',title = '',url = '',date = '',source = ''} = input && typeof input === 'object' ? input : {};
  const key = typeof input?.key === 'string' && /^(?:greenhouse|ashby|lever|workday):[\w.-]*:[\w-]{1,80}$/.test(input.key) ? input.key : historyKey(url);
  if (!line(company,240) || !line(title,300) || !line(source,40)) return null;
  const entry = {company:company.trim(),title:title.trim(),key,date:/^\d{4}-\d{2}-\d{2}/.test(date) ? date.slice(0,10) : '',source:source.trim() || 'Import'};
  return entry.key || (entry.title && companyNames(entry.company).size) ? entry : null;
}
// Returns the stored list with new rows first. A known job is not added twice.
export function mergeHistory(saved, rows) {
  const known = new Set(saved.map(entryId)), added = [];
  for (const row of rows) {
    const entry = historyEntry(row), id = entry && entryId(entry);
    if (entry && !known.has(id)) { known.add(id); added.push(entry); }
  }
  return {list:[...added,...saved],added:added.length};
}

// "same" is this exact posting. "similar" has the same title at the same company.
export function matcher(history) {
  const exact = new Map(), titles = new Map();
  for (const entry of history) {
    if (entry.key && !exact.has(posting(entry.key))) exact.set(posting(entry.key),entry);
    if (entry.title) for (const name of companyNames(entry.company,entry.key)) {
      const id = name + '|' + titleWords(entry.title);
      if (!titles.has(id)) titles.set(id,entry);
    }
  }
  return ({key = '',company = '',title = ''}) => {
    const same = key && exact.get(posting(key));
    if (same) return {kind:'same',entry:same};
    const words = title && titleWords(title);
    for (const name of words ? companyNames(company,key) : []) { const entry = titles.get(name + '|' + words); if (entry) return {kind:'similar',entry}; }
    return null;
  };
}

// Reads a CSV file with a header row. Unknown columns are ignored.
export function readHistoryFile(text) {
  if (typeof text !== 'string' || text.length > 1_500_000) throw new Error('This file is too large.');
  const rows = [[]]; let cell = '', quoted = false;
  const body = text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  for (let i = 0; i <= body.length; i++) {
    const mark = body[i];
    if (quoted && mark !== undefined) { if (mark !== '"') cell += mark; else if (body[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (mark === '"' && !cell) quoted = true;
    else if (mark === ',' || mark === '\n' || mark === undefined) { rows.at(-1).push(cell.trim()); cell = ''; if (mark === '\n') rows.push([]); }
    else cell += mark;
  }
  const names = {company:'company',employer:'company',title:'title',job:'title',position:'title',url:'url',link:'url',date:'date',applied:'date',source:'source'};
  const [head,...data] = rows, columns = head.map(name => names[name.toLowerCase()]);
  if (!columns.includes('url') && !(columns.includes('company') && columns.includes('title'))) throw new Error('This file needs a first row with company, title and url.');
  const found = data.filter(row => row.some(Boolean)).map(row => Object.fromEntries(columns.flatMap((name,i) => name ? [[name,row[i] ?? '']] : [])));
  const good = found.filter(historyEntry);
  if (!good.length) throw new Error('No applications were found in this file.');
  return {rows:good,skipped:found.length - good.length};
}
