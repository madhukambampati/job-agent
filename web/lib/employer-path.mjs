// Outbound links only. Never grant extension access, add a queue entry, or
// change a job's original application URL or Tracker identity here.
import { directDestination } from '../../extension/direct.mjs';
import { resolveAtsUrl } from '../../scripts/ats-url.mjs';
import { sources, validPosting } from '../../scripts/sources.mjs';
import { isExpired } from './jobs.mjs';
import { boardName } from './listing-display.mjs';
import { withinPublicationWindow } from './publication-window.mjs';

// Individually checked public links from the employer's careers page. See
// JOB_SOURCES.md. Keep each exact posting and form together. No job board
// lookup by title, no link substitution and no automatic refresh of this date.
const bookmarks = [{
  source:'Vena Careers', company:'Vena Solutions',
  title:'Senior Software Developer in Test (AI Products)',
  location:'Canada', countries:['canada'], workplace:'remote', remoteEligibility:'restricted',
  type:'full-time', level:'senior',
  verified:'2026-12-30T04:01:10.086Z',
  applyUrl:'https://www.lifeatvena.com/en/postings/4603e09b-0576-490c-8e46-0cc06913b44b',
  form:'https://www.lifeatvena.com/en/postings/4603e09b-0576-490c-8e46-0cc06913b44b/applications/new'
}];
const cutoff = row => Date.parse(row.verified) + 48*60*60_000;
const current = (row,now) => Date.parse(row.verified)<=now && now<cutoff(row);
const postingId = row => row.applyUrl.split('/').at(-1);

export function employerOpenings(country,now=Date.now()) {
  return bookmarks.filter(row=>current(row,now) && (country==='worldwide' || row.countries.includes(country) ||
    (country==='remote' && row.workplace==='remote'))).map(({form,...row})=>({
    ...row,countries:[...row.countries],id:'pinpoint:'+postingId(row),sourceId:postingId(row),
    directEmployer:true,metadataOnly:true,description:'',skills:[],sponsorship:{status:'unknown'},
    // The 48-hour deadline is the snapshot cutoff, never an employer closing date.
    availability:'active',sourceSnapshot:row.verified,expiresAt:new Date(cutoff(row)).toISOString(),
  }));
}

const pinpointHost = /^(?:www\.)?lifeatvena\.com$|^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.pinpointhq\.com$/;
const pinpointPath = /^\/(?:[a-z]{2}(?:-[a-zA-Z]{2})?\/)?postings\/([a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12})(\/applications\/new)?\/?$/;
const path = (url,portal,form) => ({
  kind:form?'form':'posting',url,portal,
  label:form || portal==='Workday'?'Open form':'Open employer listing'
});

function pinpoint(job,url,now) {
  if (job.atsUrl!==undefined || !URL.canParse(url)) return null;
  const {origin,hostname,pathname}=new URL(url);
  if (origin+pathname!==url || !url.startsWith('https://') || !pinpointHost.test(hostname) ||
      /^(?:app|api|admin|auth|login|sso|www)\.pinpointhq\.com$/.test(hostname)) return null;
  const match=pinpointPath.exec(pathname);
  if (!match) return null;
  const known=bookmarks.find(row=>postingId(row)===match[1]);
  if (known) {
    if (!current(known,now) || ![known.applyUrl,known.form].includes(url)) return null;
    if (job.source===known.source) {
      if (job.company!==known.company || job.title!==known.title ||
          (job.sourceId!==undefined && job.sourceId!==match[1])) return null;
      if (job.applyUrl!==undefined && (job.verified!==known.verified || job.directEmployer!==true ||
          job.applyUrl!==known.applyUrl || job.sourceId!==match[1])) return null;
      if (known.form!==known.applyUrl+'/applications/new') return null;
      return path(known.form,'Pinpoint',true);
    }
  }
  // User-supplied links only. Don't guess a form path from a public posting.
  if (job.sourceId!==undefined || job.directEmployer || bookmarks.some(row=>row.source===job.source)) return null;
  return path(url,'Pinpoint',!!match[2]);
}

function currentLink(job,now) {
  if (!job || !Number.isFinite(now) || (job.availability!==undefined && job.availability!=='active') ||
      isExpired(job,now) || (job.verified!==undefined && !withinPublicationWindow(job,now))) return '';
  const url=job.applyUrl===undefined ? job.url : job.applyUrl;
  if (typeof url!=='string' || url.length>2048 || (job.url!==undefined && job.url!==url) ||
      (job.pack && job.pack.sourceUrl!==url)) return '';
  return url;
}

const boards=new Map(sources.filter(source=>source.host && boardName('https://'+source.host)===source.name)
  .map(source=>[source.name,source]));

export function employerPath(job,now=Date.now()) {
  const url=currentLink(job,now);
  if (!url || boards.has(job.source)) return null;
  if (/^https:\/\/[a-z0-9.-]*(?:lifeatvena|pinpointhq)\.com\//.test(url)) return pinpoint(job,url,now);
  // A Tracker URL can reopen a known public destination. A feed row must
  // additionally pass the existing publisher, company and requisition checks.
  const direct=job.applyUrl!==undefined ? resolveAtsUrl(job) : job.sourceId===undefined && url;
  const route=directDestination(direct);
  if (!route || (job.atsUrl!==undefined && job.atsUrl!==route.destination)) return null;
  return path(route.destination,route.provider,!!route.form);
}

// Separate source attribution from employer destinations. Tracker retains
// the original URL but omits the feed's sourceId. Recover only an exact
// publisher path, never an employer URL from a slug, query or redirect.
export function listingPath(job,now=Date.now()) {
  const url=currentLink(job,now);
  const board=url && boards.get(job.source);
  if (!board || board.name!==boardName(url)) return null;
  const {origin,pathname}=new URL(url);
  if (/%(?![\da-f]{2})|%(?:0.|1.|7f|23|25|3f)/i.test(pathname)) return null;
  let sourceId=job.sourceId;
  const link={kind:'listing',portal:job.source,label:'View on '+job.source,url};
  if (sourceId===undefined) {
    // We Work Remotely's public slug does not encode a numeric feed ID.
    if (board.id==='wwr') return /^https:\/\/weworkremotely\.com\/remote-jobs\/[a-z0-9-]{1,240}(?:\?utm_source=rss&utm_medium=feed&utm_campaign=[a-zA-Z0-9-]{1,120})?$/.test(url) ? link : null;
    if (board.id==='himalayas') sourceId=origin+pathname;
    else if (board.id==='rfj') sourceId=pathname.split('/').at(-1);
    else if (board.id==='jobicy') sourceId=pathname.match(/^\/jobs\/(\d+)-/)?.[1];
    else sourceId=pathname.match(/-(\d+)$/)?.[1];
  }
  if (typeof sourceId!=='string' || !validPosting(board,{source:job.source,applyUrl:url,sourceId})) return null;
  return link;
}
