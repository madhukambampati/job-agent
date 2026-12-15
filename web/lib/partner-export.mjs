// These checks only govern a private download. The desktop extension must
// independently verify current employer permission and applicant consent.
import { partnerFor, resolveEmployer } from '../../extension/employer-target.mjs';
import { boardName } from './listing-display.mjs';
import { isExpired } from './jobs.mjs';
import { packetFor, validatePack } from './records.mjs';

export function submissionPartner(registry, job, prepared, now = Date.now()) {
  if (!registry.length || prepared?.dryRun || prepared?.paused || !job.applyUrl ||
      boardName(job.applyUrl) || isExpired(job,now)) return;
  return partnerFor(registry,job.applyUrl,job.company,now);
}

export function submissionPack(registry, job, prepared, pack, now = Date.now()) {
  if (!submissionPartner(registry,job,prepared,now) || !pack || pack.confirmation ||
      pack.title !== job.title || pack.sourceUrl !== job.applyUrl || pack.company !== job.company) {
    throw new Error('This review is no longer eligible. Check the posting and continue manually.');
  }
  // Keep the Tracker copy and exported packet in sync. The normal autofill
  // packet may include a whole answer bank. This channel never needs it.
  const {application} = resolveEmployer(registry,{...packetFor(pack),answers:[]},now);
  return validatePack({...pack,profile:application.profile,answers:[]});
}
