import {classifyLocation,matchesJob} from './jobs.mjs';
import {readLocal,saveLocal} from './local.mjs';
import {call,cloudTarget,requestFor} from './one-tap.mjs';
import {dailyChoices,defaultSkips} from '../../cloud/match.mjs';
import {validBoard} from '../../cloud/boards.mjs';

// Companies with public boards that had Canadian software testing jobs on December 26, 2026.
export const starters = [
  {provider:'greenhouse',board:'stackadapt',name:'StackAdapt'},{provider:'greenhouse',board:'questrade',name:'Questrade'},
  {provider:'greenhouse',board:'range',name:'Range'},{provider:'greenhouse',board:'triparc',name:'TripArc'},
  {provider:'greenhouse',board:'unbounce',name:'Unbounce'},{provider:'ashby',board:'thinkific',name:'Thinkific'},
  {provider:'greenhouse',board:'okta',name:'Okta'},{provider:'greenhouse',board:'konradgroup',name:'Konrad'},{provider:'greenhouse',board:'capco',name:'Capco'},
];
const limit = 30;
export const companyId = company => company.provider + ':' + company.board.toLowerCase();
export const companies = () => {
  const saved = readLocal('oneTapCompanies',[]);
  return (Array.isArray(saved) ? saved : []).filter(item => validBoard(item) && typeof item.name === 'string').slice(0,limit);
};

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

export async function boardJobs({provider,board,name}) {
  const {jobs} = await call('POST','board',{provider,board});
  if (!jobs) throw new Error('This job page no longer exists.');
  return jobs.map(job => {
    const countries = job.location ? classifyLocation(job.location) : [], form = job.form || job.url, target = cloudTarget(form);
    return {title:job.title,company:name,location:job.location,applyUrl:form,readUrl:job.url,posted:job.posted,countries,source:'Employer job page',
      oneTap:Boolean(target),testing:matchesJob({title:job.title,company:name,location:job.location,countries,skills:[],description:''},{country:'worldwide',query:'QA'})};
  });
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
  return {places:list(saved.places,[]),skip:list(saved.skip,defaultSkips),perDay:dailyChoices.includes(saved.perDay) ? saved.perDay : 3};
};
export const autoCompanies = () => { const own = companies(); return own.length ? own : starters; };
const autoBody = rules => {
  const {person,facts,answers,resume} = requestFor({applyUrl:'https://job-boards.greenhouse.io/example/jobs/1',title:'x',company:'x'});
  return {on:true,...rules,companies:autoCompanies(),person,facts,answers,resume};
};
export const autoStatus = () => call('GET','auto');
export const autoPreview = rules => call('POST','auto/preview',{...rules,companies:autoCompanies()});
export const autoSkip = key => call('POST','auto/skip',{key});
export async function autoStart(rules) {
  const status = await call('POST','auto',autoBody(rules));
  // The first start also follows the suggested companies, so the list shows what is checked.
  if (!companies().length) saveLocal('oneTapCompanies',starters);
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
