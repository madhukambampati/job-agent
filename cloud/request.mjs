import {portalFor} from '../extension/portals.mjs';
import {laptopTarget} from '../extension/laptop-target.mjs';

// Shared limits for the private one-tap service. The website uses the same
// checks before it sends anything.
export const maxResumeBytes = 1_000_000;
export const states = Object.freeze({
  queued:'Waiting', running:'Filling the form', submitting:'Submitting', submitted:'Submitted', questions:'Needs your answers',
  captcha:'Human check required', code:'Email code required', login:'Sign-in required', manual:'Manual application needed',
  attachment:'Resume upload failed', closed:'Job closed', unavailable:'Form could not be opened', changed:'Form changed',
  invalid:'Employer form rejected a value', refused:'Employer site refused the application', unconfirmed:'Check your email for a receipt',
  expired:'Not started in time', opened:'Finish on your laptop', repeat:'You may have applied before',
});
// A pasted link has no listing. Its title comes from the employer page.
export const linkTitle = 'Job from a link';
export const active = state => ['queued','running','submitting'].includes(state);
// A pressed Submit button is final. These can never be sent a second time.
export const final = state => ['submitting','submitted','unconfirmed','refused'].includes(state);

// Lever refuses cloud browsers (checked December 26, 2026). Respect that. Lever
// and Workday jobs wait for the owner's own Chrome instead.
const suffix = {ashby:'/application',greenhouse:''};
const hosts = {'jobs.ashbyhq.com':'ashby','job-boards.greenhouse.io':'greenhouse'};
export function cloudTarget(value) {
  if (typeof value !== 'string' || value.length > 2048 || !URL.canParse(value)) return null;
  const url = new URL(value), provider = Object.hasOwn(hosts,url.hostname) ? hosts[url.hostname] : '';
  // Some verified feeds still publish the old Greenhouse board address.
  // Reuse the same fixed Greenhouse embed as the employer board reader.
  // Never follow a redirect, copy a query string, or guess a board from a title.
  if (url.hostname==='boards.greenhouse.io') {
    const legacy=value.match(/^https:\/\/boards\.greenhouse\.io\/([a-z0-9][\w-]{0,79})\/jobs\/(\d{1,20})\/?(?:\?(?:t=gh_src=&)?gh_jid=(\d{1,20}))?$/i);
    if (!legacy || (legacy[3] && legacy[3]!==legacy[2]) || url.href!==value
      || portalFor(url.origin+url.pathname)?.job!==legacy[2]) return null;
    const [,board,id]=legacy;
    return {provider:'greenhouse',url:'https://job-boards.greenhouse.io/embed/job_app?for='+board+'&token='+id,
      key:'greenhouse:'+board.toLowerCase()+':'+id};
  }
  if (!provider) return null;
  let path = url.pathname.replace(/\/$/,'');
  if (provider === 'greenhouse' && path === '/embed/job_app') {
    const board = url.searchParams.get('for') ?? '', id = url.searchParams.get('token') ?? '';
    if (url.protocol !== 'https:' || url.port || url.username || url.password || !/^[a-z0-9][a-z0-9_-]{0,79}$/i.test(board) || !/^\d{1,20}$/.test(id)
      || url.searchParams.getAll('for').length!==1 || url.searchParams.getAll('token').length!==1
      || url.searchParams.getAll('gh_jid').some(value=>value!==id)) return null;
    return {provider,url:url.origin + path + '?for=' + board + '&token=' + id,key:'greenhouse:' + board.toLowerCase() + ':' + id};
  }
  if (suffix[provider] && !path.endsWith(suffix[provider])) path += suffix[provider];
  const link = url.origin + path, portal = portalFor(link);
  if (url.protocol !== 'https:' || url.port || url.username || url.password || !portal || portal.unsupported || portal.fixture) return null;
  if (provider==='greenhouse' && url.searchParams.getAll('gh_jid').some(value=>value!==portal.job)) return null;
  return {provider,url:link,key:provider + ':' + path.split('/')[1].toLowerCase() + ':' + portal.job.toLowerCase()};
}

export const applyTarget = value => cloudTarget(value) ?? laptopTarget(value);
export {laptopTarget};

const line = (value,max) => typeof value === 'string' && value.length <= max && !/[\p{Cc}\p{Cf}]/u.test(value);
const prose = (value,max) => typeof value === 'string' && value.length <= max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value);
const personKeys = ['givenName','familyName','name','email','tel','linkedin','github','portfolio','city','province','country','location'];
const factKeys = {workCanada:['Yes'],sponsorship:['No'],workedBefore:['No'],adult:['Yes'],livesCanada:['Yes'],source:null,salary:null,start:null,consent:[true]};
const only = (value,keys) => value && Object.getPrototypeOf(value) === Object.prototype && Object.keys(value).every(key => keys.includes(key));

export function validateRequest(input) {
  const fail = message => { throw new Error(message); };
  if (!only(input,['url','title','company','canada','person','facts','answers','resume','again']) || ![undefined,true].includes(input.again)) fail('Invalid request.');
  const target = applyTarget(input.url);
  if (!target) fail('One-tap Apply supports direct Greenhouse, Ashby, Lever and Workday jobs.');
  if (!line(input.title,240) || !input.title.trim() || !line(input.company,240) || typeof input.canada !== 'boolean') fail('Invalid job details.');
  const {person,facts,answers,resume} = input;
  if (!only(person,personKeys) || Object.values(person).some(value => !line(value,240))) fail('Check your contact details.');
  if (!person.givenName?.trim() || !person.familyName?.trim() || !person.name?.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(person.email ?? '') || !person.tel?.trim())
    fail('Add your first name, last name, email and phone.');
  if (!only(facts,Object.keys(factKeys)) || Object.entries(facts).some(([key,value]) => factKeys[key] ? !factKeys[key].includes(value) : !line(value,240))) fail('Check your saved facts.');
  if (!Array.isArray(answers) || answers.length > 200 || answers.some(item => !only(item,['question','answer']) || !line(item.question,1000) || !item.question.trim() ||
    !(prose(item.answer,5000) || (Array.isArray(item.answer) && item.answer.length <= 40 && item.answer.every(value => line(value,500)))))) fail('Check your saved answers.');
  const types = {'application/pdf':/\.pdf$/i,'application/vnd.openxmlformats-officedocument.wordprocessingml.document':/\.docx$/i};
  if (!only(resume,['name','type','bytes']) || !Object.hasOwn(types,resume.type) || !line(resume.name,120) || !types[resume.type].test(resume.name) || /[\\/]/.test(resume.name) ||
    typeof resume.bytes !== 'string' || !resume.bytes || resume.bytes.length > Math.ceil(maxResumeBytes / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(resume.bytes)) fail('Add a PDF or DOCX resume under 1 MB.');
  const {url,title,company,canada} = input;
  return {target,job:{url,title:title.trim(),company:company.trim()},data:{url:target.url,provider:target.provider,canada,person,facts,answers,resume,hasResume:true}};
}

// What the laptop may report, and what each report can follow.
const early = ['questions','captcha','code','login','manual','attachment','closed','unavailable','changed','invalid','opened'];
const reports = {running:['submitting',...early],submitting:['submitted','refused','unconfirmed','captcha','code','changed','invalid'],
  ...Object.fromEntries(['captcha','code','login','manual','changed','invalid','opened','unconfirmed'].map(state => [state,['submitted']]))};
export function laptopReport(input, state) {
  if (!only(input,['state','questions','name']) || !Object.hasOwn(reports,state) || !reports[state].includes(input.state)) return null;
  const {questions} = input, types = ['one','many','text','long','file'];
  if (input.name !== undefined && !line(input.name,240)) return null;
  if (input.state !== 'questions') return questions === undefined ? input : null;
  return Array.isArray(questions) && questions.length > 0 && questions.length <= 40 && questions.every(item => only(item,['question','type','options']) &&
    line(item.question,1000) && item.question.trim() && types.includes(item.type) &&
    (item.options === undefined ? !['one','many'].includes(item.type) : Array.isArray(item.options) && item.options.length <= 80 && item.options.every(value => line(value,500)))) ? input : null;
}
