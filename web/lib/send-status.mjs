import {active,cloudTarget,states} from '../../cloud/request.mjs';
import {validReceiptId} from '../../extension/employer-target.mjs';
import {directDestination} from '../../extension/direct.mjs';
import {progressDetails,validatePack} from './records.mjs';
import {canonicalJobUrl,readTimeline} from './track-job.mjs';
// Neither an open form, an extension transfer, nor accepting a queue job
// means an employer received the application.
export function confirmedCloud(record) {
  const target=cloudTarget(record.url);
  return record.state==='submitted' && !record.attempted && !record.laptop && !!target &&
    record.key===target.key && record.evidence===target.provider+'-receipt' &&
    Number.isSafeInteger(record.updated) && record.updated>0 && Number.isFinite(new Date(record.updated).getTime()) &&
    (record.at===undefined || (Number.isSafeInteger(record.at) && record.at<=record.updated));
}
export const mailedReceipt=record=>Number.isSafeInteger(record.mailed) && record.mailed>0 && !confirmedCloud(record);
export function sendStatus(record) {
  const {state,laptop}=record;
  // Matched by company and time only, so the applicant is asked to look at it.
  if(mailedReceipt(record)) return 'Unverified · Check possible receipt in Gmail';
  if(state==='unconfirmed'||record.attempted) return 'Submission unverified · Check for a receipt before applying again';
  if(state==='submitted') return laptop?'Submitted · Laptop report':confirmedCloud(record)?'Sent · Employer confirmed':'Submission unverified · No matching employer receipt';
  if(state==='submitting') return 'Sending…';
  if(state==='questions') return 'Needs input · Employer questions';
  if(state==='review') return 'Ready for approval · Check the completed form';
  if(active(state)) return 'Applying… '+states[state];
  if(!Object.hasOwn(states,state)) return 'Status unavailable';
  const failed=['attachment','closed','unavailable','refused','expired','changed','invalid'].includes(state);
  return (failed?'Failed':'Needs input')+' · '+states[state];
}

// The same observed flag is also used for extension receipts. Identify the
// channel by the originating event and matching saved document reference.
export function confirmationSource(row) {
  const confirmation=row.pack?.confirmation;
  if (confirmation?.kind==='applicant') return 'Confirmation reported by the applicant';
  const event=readTimeline(row.timeline).findLast(entry=>entry.status==='Applied' && ['intake','extension'].includes(entry.kind));
  if (confirmation?.kind==='observed' && row.pack.sourceUrl===row.url &&
      row.pack.company===row.company && row.pack.title===row.title) {
    if (event?.kind==='intake' && row.receipt===confirmation.reference && validReceiptId(row.receipt,[row.pack.jobId]))
      return 'Employer receipt';
    if (event?.kind==='extension') return 'Employer confirmation observed by the extension';
  }
  return 'Saved confirmation · Source unverified';
}

// Tracker is editable and can be restored from a file. Describe its evidence
// source, never promote a local label or an extension fill to a live receipt.
export function trackerEvidence(row) {
  if(row.status==='Submission unverified') return row.method==='Employer intake'
    ? 'No confirmation saved in Tracker.'
    : 'No confirmation. Check for a receipt before trying again.';
  const history=readTimeline(row.timeline);
  if(row.status==='Applied') {
    const event=history.findLast(entry=>entry.status==='Applied' && ['cloud','extension','applicant','intake'].includes(entry.kind));
    if(event?.kind==='intake' && confirmationSource(row)==='Employer receipt') return 'Employer receipt · '+row.receipt;
    if(event?.kind==='cloud') {
      if(row.method==='Laptop report') return 'Laptop report recorded';
      const receipt=/^(Greenhouse|Ashby) confirmation observed · (\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z)$/.exec(row.receipt);
      if(receipt && receipt[1].toLowerCase()===cloudTarget(row.url)?.provider && Number.isFinite(Date.parse(receipt[2]))) return receipt[0];
      return 'Cloud result recorded in Tracker';
    }
    if(event?.kind==='applicant') return 'Reported by you';
    if(event?.kind==='extension' && row.pack?.confirmation) {
      try {
        const pack=validatePack(row.pack);
        if(pack.sourceUrl && pack.sourceUrl===row.url && pack.company===row.company && pack.title===row.title)
          return pack.confirmation.kind==='observed' ? 'Extension receipt recorded' : 'Reported by you in the extension';
      } catch { /* Invalid or stale backup. A status alone is not a receipt. */ }
    }
    return 'Recorded in Tracker · No verified receipt';
  }
  if(row.date || row.receipt || row.pack?.confirmation) return '';
  if(history.some(event=>['Applied','Submission unverified'].includes(event.status))) return 'Check application history';
  const progress=history.findLast(event=>event.kind==='progress');
  if(progress && progress.status===row.status && row.pack?.sourceUrl===row.url &&
      row.pack?.company===row.company && row.pack?.title===row.title &&
      Date.parse(progress.at)>=Date.parse(row.pack?.at) &&
      directDestination(row.url)?.provider.toLowerCase()===progress.portal)
    return progressDetails(progress).summary;
  if(row.status==='Ready for review' && row.pack) return 'Draft saved · No receipt yet';
  return '';
}

// A date or a later stage is sufficient to pause a second attempt, never
// sufficient to infer delivery. Preserve a prior attempt even after edits.
const later=new Set(['Applied','Submission unverified','Recruiter contacted','Assessment',
  'Interview scheduled','Interview completed','Offer received','Rejected','Withdrawn','Closed']);
export function hasApplicationHistory(row) {
  return !!(later.has(row.status) || row.date || row.receipt || row.pack?.confirmation ||
    row.interview || row.offer || row.pack?.deliveryApproval ||
    readTimeline(row.timeline).some(event=>later.has(event.status)));
}

// URL aliases identify a potential duplicate only. Never attach one
// posting's evidence to another card or trust a changed Tracker identity.
const posting=url=>cloudTarget(url)?.key || canonicalJobUrl(url);
const identities=new WeakMap();
function matchesPosting(row,key) {
  const {url,pack}=row, source=pack?.sourceUrl;
  let cached=identities.get(row);
  if (!cached || cached.url!==url || cached.source!==source) {
    cached={url,source,key:posting(url),original:source && posting(source)};
    identities.set(row,cached);
  }
  return key===cached.key || key===cached.original;
}

export function publicStatus(job,records) {
  const key=posting(job.applyUrl);
  if(!key) return null;
  const matches=records.filter(row=>matchesPosting(row,key));
  if(!matches.length) return null;
  if(matches.length!==1) return 'Check previous applications';
  const [row]=matches;
  if(row.url!==job.applyUrl || row.title!==job.title || row.company!==job.company ||
    (row.pack?.sourceUrl && row.pack.sourceUrl!==row.url)) return 'Check application history';
  if(row.status==='Submission unverified') return 'Submission unverified';
  const evidence=trackerEvidence(row);
  if(row.status==='Applied') return 'Applied · '+evidence;
  if(evidence==='Check application history') return evidence;
  if(row.status==='Human verification required') return 'Needs input · '+(evidence || 'Human verification');
  if(row.status==='Failed') return 'Failed · '+(evidence || 'Check details');
  if(hasApplicationHistory(row)) return 'Check application history';
  if(row.pack && row.status==='Ready for review') return evidence.startsWith('Draft saved') ? evidence : evidence+' · No receipt yet';
  return null;
}
