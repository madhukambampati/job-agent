import {active,cloudTarget,states} from '../../cloud/request.mjs';
import {validReceiptId} from '../../extension/employer-target.mjs';
import {directDestination} from '../../extension/direct.mjs';
import {progressDetails,validatePack} from './records.mjs';
import {readTimeline} from './track-job.mjs';
// Neither an open form, an extension transfer, nor accepting a queue job
// means an employer received the application.
export function confirmedCloud(record) {
  const target=cloudTarget(record.url);
  return record.state==='submitted' && !record.attempted && !record.laptop && !!target &&
    record.key===target.key && record.evidence===target.provider+'-receipt' &&
    Number.isSafeInteger(record.updated) && record.updated>0 && Number.isFinite(new Date(record.updated).getTime()) &&
    (record.at===undefined || (Number.isSafeInteger(record.at) && record.at<=record.updated));
}
export function sendStatus(record) {
  const {state,laptop}=record;
  if(state==='unconfirmed'||record.attempted) return 'Submission unverified · Check for a receipt before applying again';
  if(state==='submitted') return laptop?'Submitted · Laptop report':confirmedCloud(record)?'Sent · Employer confirmed':'Submission unverified · No matching employer receipt';
  if(state==='submitting') return 'Sending…';
  if(state==='questions') return 'Needs input · Employer questions';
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
  if(row.status==='Submission unverified') return 'No confirmation. Check for a receipt before trying again.';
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

// Show the stored outcome only for this exact job. A manually edited Tracker
// label is never sufficient to claim an observed receipt.
export function publicStatus(job,records) {
  const matches=records.filter(row=>row.url && row.url===job.applyUrl && row.title===job.title && row.company===job.company);
  if(!matches.length) return null;
  if(matches.length!==1) return 'Check previous applications';
  const [row]=matches;
  if(row.status==='Submission unverified') return 'Submission unverified';
  const evidence=trackerEvidence(row);
  if(row.status==='Applied') return 'Applied · '+evidence;
  if(evidence==='Check application history') return evidence;
  if(row.status==='Human verification required') return 'Needs input · '+(evidence || 'Human verification');
  if(row.status==='Failed') return 'Failed · '+(evidence || 'Check details');
  if(row.date || row.receipt || row.pack?.confirmation) return 'Check application history';
  if(row.pack && row.status==='Ready for review') return evidence.startsWith('Draft saved') ? evidence : evidence+' · No receipt yet';
  return null;
}
