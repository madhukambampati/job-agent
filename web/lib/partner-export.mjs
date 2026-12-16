// These checks only govern a private download. The desktop extension must
// independently verify current employer permission and applicant consent.
import { partnerFor, resolveEmployer } from '../../extension/employer-target.mjs';
import { approvedIntakeUrl } from './partner-route.mjs';
import { boardName } from './listing-display.mjs';
import { isExpired } from './jobs.mjs';
import { packetFor, validatePack } from './records.mjs';

export function submissionPartner(registry, job, prepared, now = Date.now()) {
  if (!registry.length || prepared?.dryRun || prepared?.paused || !job.applyUrl ||
      boardName(job.applyUrl) || isExpired(job,now)) return;
  const partner=partnerFor(registry,job.applyUrl,job.company,now);
  if (!partner) return;
  // A manual posting has only the applicant-entered URL and its hostname.
  // Never downgrade a stale or unapproved feed record to a manual posting.
  const manual = job.id===undefined && job.sourceId===undefined && job.directEmployer===undefined &&
    !job.metadataOnly && job.atsUrl===undefined && (!job.source || job.source===new URL(partner.origin).hostname);
  if (manual || approvedIntakeUrl(job,now)) return partner;
}

export function submissionPack(registry, job, prepared, pack, now = Date.now()) {
  const partner=submissionPartner(registry,job,prepared,now);
  if (!partner || !pack || pack.confirmation ||
      pack.title !== job.title || pack.sourceUrl !== job.applyUrl || pack.company !== job.company) {
    throw new Error('This review is no longer eligible. Check the posting and continue manually.');
  }
  // Keep the Tracker copy and exported packet in sync. The normal autofill
  // packet may include a whole answer bank. This channel never needs it.
  const {application} = resolveEmployer(registry,{...packetFor(pack),answers:[]},now);
  return validatePack({...pack,profile:application.profile,answers:[],deliveryApproval:partner.approval});
}

// Reissue the same local file after a tab interruption. Never generate a
// new review ID, read private answer history or authorize a new attempt.
export function recoverReview(registry, item, now=Date.now()) {
  if (!registry.length || item?.status!=='Ready for review' || item.date || item.interview ||
      item.receipt || item.offer || item.timeline?.at(-1)?.kind!=='review') return;
  try {
    const pack=validatePack(item.pack);
    if (!pack?.deliveryApproval || pack.confirmation || pack.sourceUrl!==item.url ||
        pack.company!==item.company || pack.title!==item.title || Date.parse(pack.at)>now) return;
    const packet=packetFor(pack);
    const {application,partner}=resolveEmployer(registry,packet,now);
    if (partner.approval!==pack.deliveryApproval || Object.keys(packet.profile).length!==Object.keys(application.profile).length ||
        Object.entries(application.profile).some(([k,v])=>packet.profile[k]!==v)) return;
    return JSON.stringify(packet);
  } catch { return; }
}
