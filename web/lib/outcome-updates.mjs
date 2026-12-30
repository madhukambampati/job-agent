// Shared by the Tracker import and the original Apply review. Parsing a
// result does not change storage. The applicant approves the update separately.
import {safeHttps} from './jobs.mjs';
import {validatePack} from './records.mjs';
import {localDateKey} from './calendar.mjs';
import {withTrackerEvent,canReceiveOutcome,clearProgressFields} from './track-job.mjs';

export const firstTrackerDate = '1900-01-01';
export const lastTrackerDate = '2100-12-31';
export function validTrackerDate(value) {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < firstTrackerDate || value > lastTrackerDate) return false;
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}
export function checkedPack(item) {
  const pack = validatePack(item.pack);
  if (pack && (pack.title !== item.title || pack.company !== item.company ||
      safeHttps(pack.sourceUrl) !== safeHttps(item.url))) throw new Error('Different application.');
  return pack;
}

// Legacy outcomes can only update an unbound row. A reviewed application
// needs the matching extension job ID and the corresponding review details.
// Imported documents are never allowed to overwrite the applicant's copy.
export function outcomeUpdates(records, backup) {
  if (backup?.version !== 1 || backup.kind !== 'careerkit-extension-outcomes' ||
      !Array.isArray(backup.outcomes) || backup.outcomes.length > 300) throw new Error();
  const next = [...records];
  const seen = new Set();
  let confirmations = 0;
  for (const outcome of backup.outcomes) {
    const {title,company,status,url,jobId,confirmation,at} = outcome;
    const link = safeHttps(url);
    if (typeof url !== 'string' || !link || typeof title !== 'string' || !title.trim() ||
        !['confirmed','unverified'].includes(status)) throw new Error();
    const matching = next.filter(item=>item.url && safeHttps(item.url)===link || jobId && item.pack?.jobId===jobId);
    if (matching.length!==1 || safeHttps(matching[0].url)!==link) continue;
    const index = next.indexOf(matching[0]);
    const item = next[index];
    if (title !== item.title || (company !== undefined && company !== item.company) ||
        !canReceiveOutcome(item,at)) continue;
    const pack = checkedPack(item);
    if (jobId !== pack?.jobId || pack?.confirmation) continue;
    const confirmed = status === 'confirmed';
    let date = item.date;
    let reviewed = pack;
    // A status string alone is never a receipt, even for a legacy file.
    if (confirmed || pack || at !== undefined || confirmation !== undefined) {
      if (typeof at !== 'string' || !Number.isFinite(Date.parse(at)) || Date.parse(at)>Date.now() ||
          new Date(at).toISOString() !== at ||
          confirmed !== (confirmation !== undefined) ||
          (confirmed && (confirmation?.at !== at || !['observed','applicant'].includes(confirmation.kind)))) throw new Error();
      date ||= localDateKey(new Date(at));
      if (!validTrackerDate(date)) throw new Error();
    }
    if (pack) {
      if (company !== pack.company || !jobId) continue;
      const fields = ['template','resumeVersion','resumeText','letterText'];
      if (fields.some(field=>outcome[field] !== undefined && outcome[field] !== pack[field])) continue;
      if (Date.parse(at) < Date.parse(pack.at)) continue;
      reviewed = validatePack({...pack,confirmation});
    }
    if (!confirmed && item.status==='Submission unverified' && item.date===date) continue;
    if (seen.has(index)) throw new Error();
    seen.add(index);
    if (confirmed) confirmations++;
    next[index] = withTrackerEvent({...clearProgressFields(item),date,...(reviewed && {pack:reviewed}),status:confirmed ? 'Applied' : 'Submission unverified'},'extension');
  }
  return {next,matches:seen.size,confirmations};
}

// The open Apply sheet can only preview a minimized report about its own
// frozen pack. No backup payloads, new records, employer commands or raw
// website strings are accepted through this channel.
export function reviewResult(records, detail, snapshot) {
  const reviewId=snapshot?.jobId;
  if (!reviewId || typeof detail!=='string' || detail.length>6400) return null;
  try {
    const data=JSON.parse(detail);
    const row=data?.outcomes?.[0];
    if (!Array.isArray(data?.outcomes) || data.outcomes.length!==1 || row?.jobId!==reviewId ||
        Object.keys(data).some(key=>!['kind','version','outcomes'].includes(key)) ||
        Object.keys(row).some(key=>!['jobId','title','company','status','at','confirmation','url','template','resumeVersion'].includes(key)) ||
        (row.confirmation && Object.keys(row.confirmation).some(key=>!['kind','at','reference'].includes(key)))) return null;
    const original=records.find(item=>item.pack?.jobId===reviewId);
    if (!original || JSON.stringify(checkedPack(original))!==JSON.stringify(validatePack(snapshot)) ||
        !original.url || original.url!==row.url || original.pack.sourceUrl!==row.url ||
        original.pack.template!==row.template || original.pack.resumeVersion!==row.resumeVersion ||
        original.company!==row.company || original.title!==row.title || original.receipt || original.interview || original.offer) return null;
    const result=outcomeUpdates(records,data);
    if (result.matches!==1) return null;
    return {next:result.next, at:row.at, kind:row.confirmation?.kind ?? 'unverified'};
  } catch { return null; }
}
