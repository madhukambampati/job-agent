import { dedicated, exactRecord } from '../extension/employer-target.mjs';
import { fixture } from '../extension/partners.mjs';
import { partnerBoards } from './partner-boards.mjs';

// Never derive publication rights from a job, public URL or intake approval.
export const approvedEmployerBoards = Object.freeze(partnerBoards.map(grant=>Object.freeze({...grant})));
const approved = new WeakSet();
const publicationKeys = ['platform','board','company','origin','rights','reviewed','expires',
  'enabled','commercialReuse','staticSnapshots','minMinutes'];
const platforms = {
  greenhouse:['Greenhouse','job-boards.greenhouse.io', id=>'https://boards-api.greenhouse.io/v1/boards/'+id+'/jobs?content=true'],
  lever:['Lever','jobs.lever.co', id=>'https://api.lever.co/v0/postings/'+id+'?mode=json&limit=100'],
  ashby:['Ashby','jobs.ashbyhq.com', id=>'https://api.ashbyhq.com/posting-api/job-board/'+id],
};
export function employerSource(grant) {
  const { platform, board, company, rights, reviewed, minMinutes, origin, expires } = grant ?? {};
  const dedicatedFeed = platform === 'careerkit';
  // Require an explicit per-board record. No arbitrary endpoints, tokens,
  // custom apply domains, automatic enablement or billing credentials.
  if (grant?.enabled !== true || grant.commercialReuse !== true || grant.staticSnapshots !== true
    || typeof platform !== 'string' || (!dedicatedFeed && !Object.hasOwn(platforms, platform))
    || typeof board !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,62}$/i.test(board)
    || typeof company !== 'string' || !company.trim() || company.length>120 || /[<>\p{Cc}]/u.test(company)
    || typeof rights !== 'string' || !/^https:\/\/[a-z0-9.-]+\/[a-z0-9_./#-]*$/i.test(rights)
    || !/^\d{4}-\d{2}-\d{2}$/.test(reviewed) || !Number.isFinite(Date.parse(reviewed)) || new Date(reviewed).toISOString().slice(0,10) !== reviewed
    || !Number.isSafeInteger(minMinutes) || minMinutes < 120)
    throw new Error('Missing or invalid employer publication approval');
  if (dedicatedFeed && (!exactRecord(grant,publicationKeys) || !dedicated(origin,fixture)
    || company.trim() !== company || /[\p{Cf}\p{Cs}]/u.test(company)
    || !URL.canParse(rights) || new URL(rights).href !== rights
    || typeof expires !== 'string' || expires.length !== 24 || !(Date.parse(expires) > Date.parse(reviewed))
    || new Date(expires).toISOString() !== expires))
    throw new Error('Missing or invalid employer publication approval');
  const maxPages=grant.maxPages===undefined?1:grant.maxPages;
  if ((maxPages!==1 && !(platform==='lever' && [2,3].includes(maxPages) && expires)) ||
      (expires!==undefined && (typeof expires!=='string' || expires.length!==24 ||
       !(Date.parse(expires)>Date.parse(reviewed)) || new Date(expires).toISOString()!==expires)))
    throw new Error('Missing or invalid employer publication approval');
  const [label,host,endpoint] = dedicatedFeed
    ? ['AspirantsForYou',new URL(origin).hostname,()=>origin+'/jobs/careerkit.json']
    : platforms[platform];
  const row = Object.freeze({
    id:platform+'-'+board, platform, board, company, rights, reviewed, minMinutes,
    ...(dedicatedFeed ? {origin} : {}), ...(expires ? {expires}:{}),
    name:company+' via '+label+' ('+board+')', host, endpoint:endpoint(board), maxPages, siteOnly:true,
  });
  approved.add(row);
  return row;
}

export const approvedSource = (source, now = Date.now()) => approved.has(source) &&
  (!source.expires || (Date.parse(source.reviewed) <= now && now < Date.parse(source.expires)));

export function validEmployerPosting(source, id, url) {
  if (!approvedSource(source) || typeof url !== 'string') return false;
  if (source.platform === 'careerkit')
    return typeof id === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/.test(id) && url === source.origin+'/jobs/'+id;
  const base = 'https://' + source.host + '/' + source.board + '/';
  if (source.platform === 'greenhouse') return /^\d{1,20}$/.test(id) && url === base+'jobs/'+id;
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) return false;
  const form = source.platform === 'lever' ? '/apply' : '/application';
  return url === base+id || url === base+id+form;
}

// Share publisher identities with the direct-employer filter without loading
// the complete collection pipeline into every module using job filters.
export const employerSources = Object.freeze(approvedEmployerBoards.map(employerSource));
const intakeBoards = new Map(employerSources.filter(row => row.platform === 'careerkit').map(row=>[row.name,row]));
export function hasPublishedRoute(job, now = Date.now()) {
  const source = intakeBoards.get(job?.source);
  return Boolean(source && approvedSource(source,now) && job.directEmployer === true &&
    job.company === source.company && Date.parse(job.verified) >= Date.parse(source.reviewed) &&
    validEmployerPosting(source,job.sourceId,job.applyUrl));
}
