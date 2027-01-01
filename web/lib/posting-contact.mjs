// Who a role reports to, when the employer's own public posting says so.
// Nothing is guessed. A team, a client or "this role" is never a person.
import {cloudTarget} from '../../cloud/request.mjs';
import {descriptionText} from './posting-text.mjs';

const role = /\b(?:manager|director|head|lead(?:er)?|vp|svp|evp|avp|president|chief|c[a-z]o|partner|controller|supervisor|owner|founder|principal|superintendent|executive)\b/i;
const word = "(?:\\p{Lu}[\\p{L}\\p{M}\\d.'’&/-]*|&)";
const title = new RegExp('^(?:the |our |a |an |one of the |one of our )?('+word+'(?:,? (?:(?:of|and|for|the|in) ){0,2}'+word+'){0,9})','u');
const person = /^\p{Lu}[\p{L}\p{M}'’.-]+(?: (?:de|da|del|van|von|der|la|el|al|bin))*(?: (?:de |da |del |van |von |der |la )?\p{Lu}[\p{L}\p{M}'’.-]*){1,3}$/u;
// The name of a department can look like a name of a person.
const team = /\b(?:team|department|operations|engineering|sales|marketing|finance|product|support|success|materials|technology|people|partners?|quality|services|human|resources|board)\b/i;
// Stop at the next sentence and at ", the <other role>".
const tidy = value => value.replace(/\s+/g,' ').replace(/, the .*$/i,'').replace(/(?<!\b(?:Sr|Jr|Dr|Mr|Ms|Mrs|St|[A-Z]))\. .*$/,'').replace(/[\s,;:.|–—-]+$/,'').trim();

export function postingContact(text) {
  if (typeof text !== 'string') return null;
  // A label at the start of a line names one person or one title.
  for (const [,rest] of text.slice(0,60_000).matchAll(/(?:^|\n|\|)[ \t]*(?:report(?:s|ing) to|hiring manager)[ \t]*:[ \t]*([^\n]{3,160})/gi)) {
    const [first,...more] = rest.split(/\s*[,|]\s*/).map(tidy).filter(Boolean);
    if (first && person.test(first) && !role.test(first) && !team.test(first)) {
      const [own,next=''] = rest.split(/\s*\|\s*/), job = tidy(own.includes(',') ? own.slice(own.indexOf(',')+1) : next || more.join(', '));
      return {name:first,title:role.test(job) && job.length <= 90 ? job : ''};
    }
    const named = tidy(title.exec(rest)?.[1] ?? '');
    if (named && role.test(named)) return {name:'',title:named};
  }
  for (const [,rest] of text.slice(0,60_000).matchAll(/\b(?:report(?:s|ing)?)(?: directly)? (?:in)?to ([^\n]{3,160})/gi)) {
    const named = tidy(title.exec(rest)?.[1] ?? '');
    if (named && role.test(named)) return {name:'',title:named};
  }
  return null;
}

// A recruiter or a contact address the employer printed in the posting, with the
// sentence it came from. Addresses for other purposes are left out.
const recruiterRole = /\b(?:recruiters?|recruitment|talent(?: acquisition)?|sourcer|hr|human resources|people (?:partner|operations))\b/i;
const otherUse = /\b(?:accommodat\w*|accessib\w*|disab\w*|privacy|personal (?:data|information)|fraud\w*|scams?|phishing|suspicious|agenc\w*|legal|press|media|unsubscribe|equal opportunit\w*)\b/i;
const email = /(?<![\w.+-])[a-z\d][\w.+-]{0,60}@(?:[a-z\d-]{1,60}\.){1,4}[a-z]{2,10}\b/i;
export function publishedContacts(text) {
  if (typeof text !== 'string') return [];
  const found = [];
  const add = item => { if (found.length < 3 && !found.some(old => old.name === item.name && old.email === item.email)) found.push(item); };
  // A label may end a line, so sentences never cross lines.
  for (const line of text.slice(0,60_000).split('\n')) {
    for (const part of line.split(/(?<=[a-z\d)][.!?])\s+(?=\p{Lu})/u)) {
      const quote = part.replace(/\s+/g,' ').trim();
      if (!quote || quote.length > 400) continue;
      const label = quote.match(/^(?:your |the |our )?((?:\w+ ){0,2}(?:recruiter|talent acquisition(?: (?:partner|specialist|manager))?|recruitment contact|contact(?: person)?))\s*(?::|is)\s*(.+)$/i);
      const name = label ? tidy(label[2].split(/\s*[,|(<]\s*/)[0].replace(email,'')) : '';
      const address = otherUse.test(line) ? '' : quote.match(email)?.[0].toLowerCase() ?? '';
      const named = name && person.test(name) && !role.test(name) && !team.test(name) ? name : '';
      const title = recruiterRole.test(label?.[1] ?? '') ? 'Recruiter' : '';
      if (named || (address && (title || recruiterRole.test(quote) || /\b(?:careers?|jobs?|hiring|recruit\w*|talent|hr|resumes?|cv|appl(?:y|ication|ications)|questions?|contact)\b/i.test(quote))))
        add({name:named,title,email:address,quote});
    }
  }
  return found;
}

// Fixed public endpoints only. The saved link selects a board and a job.
export function contactEndpoint(link) {
  const target = cloudTarget(link);
  if (!target) return null;
  const url = new URL(target.url);
  if (target.provider === 'greenhouse') {
    const [,board,id] = target.key.split(':');
    return {provider:'greenhouse',id,url:'https://boards-api.greenhouse.io/v1/boards/'+encodeURIComponent(board)+'/jobs/'+id};
  }
  const [,board,id] = url.pathname.split('/');
  return target.provider === 'ashby' && id ? {provider:'ashby',id:id.toLowerCase(),url:'https://api.ashbyhq.com/posting-api/job-board/'+board} : null;
}

const limit = 8_000_000;
async function readPosting(link,load) {
  const source = contactEndpoint(link);
  if (!source) return null;
  const response = await load(source.url,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12_000)});
  if (!response.ok || Number(response.headers.get('content-length')) > limit) return null;
  const text = await response.text();
  if (text.length > limit) return null;
  const data = JSON.parse(text);
  const job = source.provider === 'ashby' ? data?.jobs?.find(item => item?.id === source.id) : String(data?.id) === source.id ? data : null;
  const html = source.provider === 'ashby' ? job?.descriptionHtml : job?.content;
  return typeof html === 'string' ? {job,posting:descriptionText(html)} : null;
}

// The title, employer and description of the one posting a pasted link names.
// Ashby does not send the employer's name, so its board name is a first guess
// the applicant can correct.
export async function readPostingLink(link,load = fetch) {
  const found = await readPosting(link,load);
  const label = text => typeof text === 'string' && text.length <= 240 && !/[<>\p{Cc}\p{Cf}\ufffd]/u.test(text) ? text.replace(/\s+/g,' ').trim() : '';
  const title = label(found?.job.title);
  if (!title) return {read:false};
  const board = contactEndpoint(link).provider === 'ashby' ? decodeURIComponent(new URL(link).pathname.split('/')[1]).replace(/[-_]+/g,' ').replace(/(^| )\p{L}/gu,letter => letter.toUpperCase()) : '';
  return {read:true,title,company:label(found.job.company_name) || label(board),description:found.posting};
}

export async function readPostingContact(link,load = fetch) {
  const found = await readPosting(link,load);
  if (!found) return {contact:null,read:false};
  const {posting} = found;
  return {contact:postingContact(posting),people:publishedContacts(posting),text:posting.slice(0,60_000),read:true};
}
