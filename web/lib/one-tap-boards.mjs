import {classifyLocation,matchesJob,matchesListing,postedTime,safeHttps} from './jobs.mjs';
import {employmentOptions,employmentType} from './employment.mjs';
import {readLocal,saveLocal} from './local.mjs';
import {approvedText,call,cloudTarget,pastJobs,readSetup,requestFor} from './one-tap.mjs';
import {companyChoices,companyDefault,companyLimit,dailyChoices,defaultSkips,matchChoices,modeChoices,workMode} from '../../cloud/match.mjs';
import {validBoard} from '../../cloud/boards.mjs';

// Companies with public boards that had Canadian software testing jobs on December 26 or 27, 2026.
export const starters = [
  {provider:'greenhouse',board:'stackadapt',name:'StackAdapt'},{provider:'greenhouse',board:'questrade',name:'Questrade'},
  {provider:'greenhouse',board:'range',name:'Range'},{provider:'greenhouse',board:'triparc',name:'TripArc'},
  {provider:'greenhouse',board:'unbounce',name:'Unbounce'},{provider:'ashby',board:'thinkific',name:'Thinkific'},
  {provider:'greenhouse',board:'okta',name:'Okta'},{provider:'greenhouse',board:'konradgroup',name:'Konrad'},{provider:'greenhouse',board:'capco',name:'Capco'},
  {provider:'greenhouse',board:'ttcglobal',name:'TTC Global'},{provider:'greenhouse',board:'zafinlabsamericasinc',name:'Zafin'},{provider:'greenhouse',board:'kaseya',name:'Kaseya'},
];
// Other employers with open Canadian jobs on a supported form on December 31, 2026. Never
// followed until the owner adds them, so Auto-apply cannot reach them by itself.
export const moreEmployers = [
  {provider:'ashby',board:'cohere',name:'Cohere'},
  {provider:'ashby',board:'lightspeedhq',name:'Lightspeed'},
  {provider:'ashby',board:'neofinancial',name:'Neo Financial'},
  {provider:'ashby',board:'1password',name:'1Password'},
  {provider:'ashby',board:'jobber',name:'Jobber'},
  {provider:'ashby',board:'xero',name:'Xero'},
  {provider:'ashby',board:'ramp',name:'Ramp'},
  {provider:'ashby',board:'clickhouse',name:'ClickHouse'},
  {provider:'ashby',board:'wealthsimple',name:'Wealthsimple'},
  {provider:'ashby',board:'hopper',name:'Hopper'},
  {provider:'ashby',board:'benevity',name:'Benevity'},
  {provider:'ashby',board:'sophos',name:'Sophos'},
  {provider:'ashby',board:'trulioo',name:'Trulioo'},
  {provider:'ashby',board:'replicant',name:'Replicant'},
  {provider:'ashby',board:'datatonic',name:'Datatonic'},
  {provider:'ashby',board:'procurify',name:'Procurify'},
  {provider:'ashby',board:'gorgias',name:'Gorgias'},
  {provider:'ashby',board:'klue',name:'Klue'},
  {provider:'ashby',board:'sentry',name:'Sentry'},
  {provider:'ashby',board:'miovision',name:'Miovision'},
  {provider:'ashby',board:'loopio',name:'Loopio'},
  {provider:'greenhouse',board:'clutch',name:'Clutch'},
  {provider:'greenhouse',board:'affirm',name:'Affirm'},
  {provider:'greenhouse',board:'robinhood',name:'Robinhood'},
  {provider:'greenhouse',board:'reddit',name:'Reddit'},
  {provider:'greenhouse',board:'appfire',name:'Appfire'},
];
// One preview checks every company, within 50 requests on the free plan.
export const limit = companyLimit;
export const companyId = company => company.provider + ':' + company.board.toLowerCase();
export const companies = () => {
  // The suggestions are followed until the owner changes the list.
  const saved = readLocal('oneTapCompanies',null);
  return (Array.isArray(saved) ? saved : starters).filter(item => validBoard(item) && typeof item.name === 'string').slice(0,limit);
};

// Employers with a Canadian job in today's public feed on a form that Apply supports.
export function hiringNow(jobs, followed) {
  const known = new Set(followed.map(companyId)), found = new Map();
  for (const job of jobs) {
    if (!job.countries?.includes('canada')) continue;
    const [provider,board] = cloudTarget(job.applyUrl)?.key.split(':') ?? [], company = {provider,board,name:String(job.company ?? '').trim().slice(0,120)};
    if (validBoard(company) && company.name && !known.has(companyId(company)) && !found.has(companyId(company))) found.set(companyId(company),company);
  }
  return [...found.values()].slice(0,20);
}

// The same employers, limited to one role and to openings the owner has not
// applied to. Titles are shown, so the owner decides which employers to add.
/** @param {any[]} jobs @param {any[]} followed @param {string} role @param {(job:any)=>any} [applied] */
export function hiringRole(jobs, followed, role, applied = job => false) {
  const open = jobs.filter(job => matchesJob({title:job.title ?? ''},{role}) && !applied(job));
  return hiringNow(open,followed).map(company => ({company,
    titles:[...new Set(open.filter(job => cloudTarget(job.applyUrl)?.key.startsWith(companyId(company)+':')).map(job => job.title))]}));
}

// A name is only a guess at the board address. The person sees what was found.
export function boardGuesses(value) {
  const input = value.trim();
  if (/^https?:\/\//i.test(input)) {
    if (!URL.canParse(input)) return [];
    const url = new URL(input), board = url.pathname.split('/')[1] ?? '';
    const provider = {'job-boards.greenhouse.io':'greenhouse','boards.greenhouse.io':'greenhouse','jobs.ashbyhq.com':'ashby'}[url.hostname];
    const company = {provider,board,name:board};
    return provider && validBoard(company) ? [company] : [];
  }
  const words = input.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/&/g,' and ').replace(/['’]/g,'')
    .replace(/[\s,]+(?:inc|ltd|limited|corp|corporation)\.?$/,'').match(/[a-z0-9]+/g) ?? [];
  const boards = [...new Set([words.join(''),words.join('-')])];
  return boards.flatMap(board => ['greenhouse','ashby'].map(provider => ({provider,board,name:input}))).filter(validBoard);
}

export function boardListing(company,job,verified) {
  const {provider,name}=company, followedId=companyId(company);
  const form=safeHttps(job.form || job.url), readUrl=safeHttps(job.url), target=cloudTarget(form);
  const oneTap=!!target?.key.startsWith(followedId+':');
  const location=job.location || '', workplace=workMode(job);
  const countries=location && !/^(?:remote|hybrid|on[ -]?site|worldwide|remote[, -]+worldwide)$/i.test(location) ? classifyLocation(location) : [];
  const type=employmentType(job);
  const remoteEligibility=workplace!=='remote'?'unknown':/^(?:remote[, -]+)?worldwide$/i.test(job.location)?'worldwide'
    :countries.some(code=>code!=='other')?'restricted':'unknown';
  const listing={title:job.title,company:name,provider,followedId,location,countries,workplace,remoteEligibility,
    type:employmentOptions.includes(type)||type==='mixed'?type:'',salary:job.salary,source:'Employer job page',
    applyUrl:form,readUrl,oneTap,directEmployer:oneTap,sourceId:oneTap?target.key:'',verified,
    posted:!job.updatedOnly && Number.isFinite(postedTime(job.posted)) ? job.posted : undefined,
    metadataOnly:true,sponsorship:{status:'unknown'},skills:[],description:''};
  return {...listing,testing:matchesJob(listing,{country:'worldwide',query:'QA'})};
}

/** @param {any} company @param {AbortSignal} [signal] */
export async function boardJobs(company,signal) {
  const {provider,board}=company;
  const {jobs} = await call('POST','board',{provider,board},signal);
  if (!jobs) throw new Error('This job page no longer exists.');
  const verified=new Date().toISOString();
  return jobs.map(job=>boardListing(company,job,verified)).filter(job=>job.readUrl && job.applyUrl);
}

// Null means a mismatch. A named gap can be reviewed separately, but
// doesn't count as a match. Never relax a known conflict for that review.
export function boardFit(job,filter) {
  if (filter.country && filter.country!=='worldwide' && !job.countries.includes(filter.country)) return null;
  const gaps=[];
  if (filter.workplace && !job.workplace) gaps.push('work mode');
  if (filter.type && !job.type) gaps.push('employment type');
  if ((filter.minSalary || filter.maxSalary || filter.currency || filter.payPeriod) && !job.salary) gaps.push('pay');
  const criteria=gaps.length ? {...filter,includeUnknown:true,
    ...(!job.salary && {minSalary:'',maxSalary:'',currency:'',payPeriod:''})} : filter;
  return matchesListing(job,criteria) ? gaps : null;
}

export async function addCompany(value) {
  const guesses = typeof value === 'string' ? boardGuesses(value) : [value], saved = companies();
  if (!guesses.length) throw new Error('Enter a company name, or a link from job-boards.greenhouse.io or jobs.ashbyhq.com.');
  const results = await Promise.allSettled(guesses.map(async company => ({company,jobs:await boardJobs(company)})));
  // An empty board under a guessed name is usually another company’s old page.
  const found = results.flatMap(result => result.status === 'fulfilled' && result.value.jobs.length ? [result.value] : []);
  if (!found.length) {
    const failure = results.find(result => result.status === 'rejected' && !/no longer exists/.test(result.reason.message));
    throw new Error(failure ? failure.reason.message : 'No Greenhouse or Ashby job page was found with this name. Open the company’s careers page and paste its job link here.');
  }
  const known = new Set(saved.map(companyId)), next = [...saved,...found.map(item => item.company).filter(company => !known.has(companyId(company)))];
  if (next.length > limit) throw new Error('You can follow up to ' + limit + ' companies. Remove one first.');
  if (!saveLocal('oneTapCompanies',next)) throw new Error('Could not save on this device.');
  return found;
}
// Employers in the private Already applied list often post again. These boards are
// read once, and only those with a Canadian testing job for 1-tap are followed.
export function pastBoards(rows = pastJobs()) {
  const known = new Set(companies().map(companyId)), found = new Map();
  for (const {key,company} of rows) {
    const [provider,board = ''] = (key ?? '').split(':'), item = {provider,board,name:company || board};
    // Boards named "internal" are for current employees.
    if (validBoard(item) && !/internal/i.test(board) && !known.has(companyId(item)) && !found.has(companyId(item))) found.set(companyId(item),item);
  }
  return [...found.values()];
}
export const tapReady = job => job.oneTap && job.testing && job.countries.includes('canada');
export async function followPast(progress = (_done, _total) => {}) {
  const queue = pastBoards(), total = queue.length, found = []; let checked = 0, failed = 0;
  await Promise.all([0,1,2,3].map(async () => {
    while (queue.length) {
      const company = queue.shift();
      try { const jobs = await boardJobs(company); if (jobs.some(tapReady)) found.push({company,jobs}); }
      catch (error) { if (!/no longer exists/.test(error.message)) failed++; }
      progress(++checked,total);
    }
  }));
  const saved = companies(), added = found.sort((a,b) => b.jobs.filter(tapReady).length - a.jobs.filter(tapReady).length).slice(0,limit - saved.length);
  if (added.length && !saveLocal('oneTapCompanies',[...saved,...added.map(item => item.company)])) throw new Error('Could not save on this device.');
  return {total,failed,added,left:found.length - added.length};
}
export function removeCompany(company) {
  const id = companyId(company), seen = readLocal('oneTapBoardSeen',{});
  saveLocal('oneTapCompanies',companies().filter(item => companyId(item) !== id));
  if (seen && typeof seen === 'object') { delete seen[id]; saveLocal('oneTapBoardSeen',seen); }
}

// Marks jobs that were not on the list at the previous visit. The first visit marks none.
export function markSeen(company, jobs) {
  const stored = readLocal('oneTapBoardSeen',{}), seen = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  const id = companyId(company), before = Array.isArray(seen[id]) ? new Set(seen[id]) : null, rows = jobs.filter(job => job.testing);
  saveLocal('oneTapBoardSeen',{...seen,[id]:rows.map(job => job.readUrl).slice(0,200)});
  return jobs.map(job => ({...job,fresh:Boolean(before && job.testing && !before.has(job.readUrl))}));
}

// Auto-apply settings. This device keeps a copy so that later changes to the
// resume, answers or companies also reach the private service.
const autoSaved = () => { const saved = readLocal('oneTapAuto',{}); return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}; };
export const autoRules = () => {
  const saved = autoSaved(), list = (value,other) => Array.isArray(value) ? value.filter(word => typeof word === 'string') : other;
  return {places:list(saved.places,[]),skip:list(saved.skip,defaultSkips),perDay:dailyChoices.includes(saved.perDay) ? saved.perDay : 5,companyDays:companyChoices.includes(saved.companyDays) ? saved.companyDays : companyDefault,ask:saved.ask !== false,
    titles:list(saved.titles,[]),modes:list(saved.modes,[]).filter(mode => modeChoices.includes(mode)),types:list(saved.types,[]).filter(type => employmentOptions.includes(type)),
    minPay:Number.isSafeInteger(saved.minPay) && saved.minPay > 0 ? saved.minPay : 0,minMatch:matchChoices.includes(saved.minMatch) ? saved.minMatch : 0};
};
// Companies where the applicant is already talking to someone. Another automatic
// application there could get in the way.
const talking = () => {
  const rows = readLocal('tracker',[]);
  return [...new Set((Array.isArray(rows) ? rows : []).filter(row => ['Assessment','Interview scheduled','Interview completed','Offer received'].includes(row?.status) && typeof row.company === 'string')
    .map(row => row.company.replace(/[\p{Cc}\p{Cf}]+/gu,' ').trim().slice(0,120)).filter(Boolean))].slice(0,100);
};
// The text is needed only to compare the resume with a description.
const matchText = ({minMatch}) => {
  const text = approvedText();
  if (minMatch && !text) throw new Error('Save your resume in Profile to use a lowest match.');
  return text ? {text} : {};
};
const autoBody = rules => {
  const {person,facts,answers,resume} = requestFor({applyUrl:'https://job-boards.greenhouse.io/example/jobs/1',title:'x',company:'x'});
  const list = companies(), ids = new Set(list.map(companyId));
  const employers = Object.fromEntries(Object.entries(readSetup().employers ?? {}).filter(([id]) => ids.has(id)));
  return {on:true,...rules,hold:talking(),...matchText(rules),companies:list,person,facts,answers,resume,...(Object.keys(employers).length && {employers})};
};
export const autoStatus = () => call('GET','auto');
export const autoPreview = rules => call('POST','auto/preview',{...rules,hold:talking(),...matchText(rules),companies:companies()});
export const autoSkip = key => call('POST','auto/skip',{key});
export async function autoStart(rules) {
  const status = await call('POST','auto',autoBody(rules));
  saveLocal('oneTapAuto',{...rules,on:true});
  return status;
}
export async function autoStop() {
  const status = await call('POST','auto',{on:false});
  saveLocal('oneTapAuto',{...autoRules(),on:false});
  return status;
}
export const autoPause = paused => call('POST','auto/pause',{paused});
export async function syncAuto() {
  if (autoSaved().on !== true) return;
  if (!companies().length) { await autoStop(); return; }
  try { await call('POST','auto',{...autoBody(autoRules()),update:true}); }
  catch (error) { if (/is off/.test(error.message)) saveLocal('oneTapAuto',{...autoRules(),on:false}); else throw error; }
}
