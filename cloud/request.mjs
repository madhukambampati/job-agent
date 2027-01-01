import {portalFor} from '../extension/portals.mjs';
import {laptopTarget} from '../extension/laptop-target.mjs';

// Shared limits for the private one-tap service. The website uses the same
// checks before it sends anything.
export const maxResumeBytes = 1_000_000;
export const maxCoverBytes = 300_000;
export const maxCoverText = 12_000;
export const maxRequestBytes = 2_000_000;
export const states = Object.freeze({
  queued:'Waiting', running:'Filling the form', submitting:'Submitting', submitted:'Submitted', questions:'Needs your answers', review:'Ready for your approval',
  captcha:'Human check required', code:'Email code required', login:'Sign-in required', manual:'Manual application needed',
  attachment:'Check the selected documents', closed:'Job closed', unavailable:'Form could not be opened', changed:'Form changed',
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
const personKeys = ['givenName','familyName','name','email','tel','linkedin','github','portfolio','street','postalCode','city','province','country','location'];
const factKeys = {workCanada:['Yes'],sponsorship:['No'],workedBefore:['No'],adult:['Yes'],livesCanada:['Yes'],anyEmployer:['Yes'],referred:['No'],employer:null,source:null,salary:null,start:null,consent:[true],dataConsent:[true]};
const only = (value,keys) => value && Object.getPrototypeOf(value) === Object.prototype && Object.keys(value).every(key => keys.includes(key));
const docx = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
function validFile(file,limit) {
  if (!only(file,['name','type','bytes']) || !line(file.name,120) || /[\\/]/.test(file.name)) return false;
  const pdf = file.type === 'application/pdf';
  if (!(pdf ? /\.pdf$/i.test(file.name) : file.type === docx && /\.docx$/i.test(file.name))) return false;
  const {bytes} = file;
  if (typeof bytes !== 'string' || bytes.length > Math.ceil(limit / 3) * 4 ||
      bytes.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(bytes)) return false;
  const size = bytes.length / 4 * 3 - (bytes.endsWith('==') ? 2 : bytes.endsWith('=') ? 1 : 0);
  // Match the local uploader's PDF / ZIP signatures without unpacking private files.
  return size <= limit && atob(bytes.slice(0,8)).startsWith(pdf ? '%PDF' : 'PK\x03\x04');
}

export const validAnswers = answers => Array.isArray(answers) && answers.length <= 200 && answers.every(item => only(item,['question','answer']) && line(item.question,1000) && item.question.trim() &&
  (prose(item.answer,5000) || (Array.isArray(item.answer) && item.answer.length <= 40 && item.answer.every(value => line(value,500)))));

export function validateRequest(input) {
  const fail = message => { throw new Error(message); };
  if (!only(input,['url','title','company','canada','person','facts','answers','resume','again','reviewedDocuments','cover','coverText','showForm']) ||
      ![undefined,true].includes(input.again) || ![undefined,true].includes(input.reviewedDocuments) || ![undefined,true].includes(input.showForm)) fail('Invalid request.');
  const target = applyTarget(input.url);
  if (!target) fail('Choose a direct Greenhouse, Ashby, Lever or Workday job link.');
  if (!line(input.title,240) || !input.title.trim() || !line(input.company,240) || typeof input.canada !== 'boolean') fail('Invalid job details.');
  const {person,facts,answers,resume,cover,coverText,reviewedDocuments} = input;
  if (!only(person,personKeys) || Object.values(person).some(value => !line(value,240))) fail('Check your contact details.');
  if (!person.givenName?.trim() || !person.familyName?.trim() || !person.name?.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(person.email ?? '') || !person.tel?.trim())
    fail('Add your first name, last name, email and phone.');
  if (!only(facts,Object.keys(factKeys)) || Object.entries(facts).some(([key,value]) => factKeys[key] ? !factKeys[key].includes(value) : !line(value,240))) fail('Check your saved facts.');
  if (!validAnswers(answers)) fail('Check your saved answers.');
  if (input.showForm && !cloudTarget(input.url)) fail('The completed form can be shown only for a direct Greenhouse or Ashby form.');
  if (!validFile(resume,maxResumeBytes)) fail('Add a PDF or DOCX resume under 1 MB.');
  if ((cover !== undefined || coverText !== undefined) && !reviewedDocuments) fail('Review the documents before sending.');
  if (reviewedDocuments && !cloudTarget(input.url)) fail('Reviewed documents require a direct Greenhouse or Ashby form.');
  if (cover !== undefined && (!validFile(cover,maxCoverBytes) || cover.type !== docx ||
      cover.name.toLowerCase() === resume.name.toLowerCase() || cover.bytes === resume.bytes))
    fail('Add a separate DOCX cover letter under 300 KB.');
  if (coverText !== undefined && (!prose(coverText,maxCoverText) || !coverText.trim())) fail('Check the cover letter text (up to 12,000 characters).');
  // Count base64 directly, without repeatedly encoding large files when
  // the website checks whether the applicant's default profile is ready.
  const metadata = {...input,resume:{...resume,bytes:''},...(cover && {cover:{...cover,bytes:''}})};
  if (new TextEncoder().encode(JSON.stringify(metadata)).length + resume.bytes.length + (cover?.bytes.length ?? 0) > maxRequestBytes)
    fail('The documents and answers together exceed 2 MB.');
  const {url,title,company,canada} = input;
  const job = {url,title:title.trim(),company:company.trim(),...(reviewedDocuments && {reviewedDocuments})};
  const data = {url:target.url,provider:target.provider,canada,person,facts,answers,resume,hasResume:true,
    ...(reviewedDocuments && {reviewedDocuments}),...(cover && {cover}),...(coverText && {coverText}),...(input.showForm && {showForm:true})};
  return {target,job,data};
}

// Answers the owner gave to one employer's own questions. They are used only for that employer.
export function validateEmployers(input, companies) {
  if (input === undefined) return {};
  const known = new Set(companies.map(({provider,board}) => provider + ':' + board.toLowerCase()));
  if (!only(input,[...known]) || Object.values(input).some(list => !validAnswers(list)) ||
      new TextEncoder().encode(JSON.stringify(input)).length > 400_000) throw new Error('Check your answers for employers.');
  return input;
}

// The employer's own answers come first. A saved general answer never replaces them.
const asked = value => value.normalize('NFKC').toLowerCase().replace(/[\u2018\u2019]/g,"'").replace(/[^\p{L}\p{N}+#']+/gu,' ').trim();
// New answers replace older ones to the same question.
export const newerAnswers = (fresh, old) => { const known = new Set(fresh.map(item => asked(item.question))); return [...fresh,...old.filter(item => !known.has(asked(item.question)))].slice(0,200); };
// Every question the form still asks has an answer, and nothing else is added.
export function answersAll(answers, questions) {
  if (!validAnswers(answers) || answers.length !== questions.length) return false;
  const given = new Set(answers.map(item => asked(item.question))), wanted = new Set(questions.map(item => asked(item.question)));
  return given.size === wanted.size && [...given].every(name => wanted.has(name)) && answers.every(item => Array.isArray(item.answer) ? item.answer.length : item.answer.trim());
}

export function answersAt(employers, key, answers) {
  const own = employers?.[(key ?? '').split(':').slice(0,2).join(':').toLowerCase()] ?? [], known = new Set(own.map(item => asked(item.question)));
  return [...own,...answers.filter(item => !known.has(asked(item.question)))].slice(0,200);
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
