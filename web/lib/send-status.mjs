import {active,states} from '../../cloud/request.mjs';
// Neither an open form, an extension transfer, nor accepting a queue job
// means an employer received the application.
export function sendStatus(record) {
  const {state,laptop}=record;
  if(state==='submitted') return laptop?'Submitted · Laptop report':'Sent · Employer confirmed';
  if(state==='unconfirmed'||record.attempted) return 'Submission unverified · Check for a receipt before applying again';
  if(state==='submitting') return 'Sending…';
  if(active(state)) return 'Applying… '+states[state];
  if(!Object.hasOwn(states,state)) return 'Status unavailable';
  const failed=['attachment','closed','unavailable','refused','expired','changed','invalid'].includes(state);
  return (failed?'Failed':'Needs input')+' · '+states[state];
}

// Show the stored outcome only for this exact job. A manually edited Tracker
// label is never sufficient to claim an observed receipt.
export function publicStatus(job,records) {
  const matches=records.filter(row=>row.url && row.url===job.applyUrl && row.title===job.title && row.company===job.company);
  if(!matches.length) return null;
  if(matches.length!==1) return 'Check previous applications';
  const [row]=matches;
  if(row.status==='Submission unverified') return 'Submission unverified';
  if(row.status==='Applied') return 'Applied · Recorded in Tracker';
  if(row.status==='Human verification required') return 'Needs input · Human verification';
  if(row.status==='Failed') return 'Failed · Check details';
  if(row.date || row.receipt || row.pack?.confirmation) return 'Check application history';
  if(row.pack && row.status==='Ready for review') return 'Draft saved · No receipt yet';
  return null;
}
