import {localDateKey} from './calendar.mjs';
import {companyKey, guard, isLocalPreparation, validatePack} from './records.mjs';
import {appliedBefore,isTracked, outstandingReview, validateTimeline} from './track-job.mjs';

// Extension JSON can authorize the same reviewed fill as a paired transfer.
// A second click in this sheet may reuse exactly one untouched reservation.
// A different tab, a modified record or any attempted fill cannot claim it.
export function checkHandoff(records,job,settings,baseId,reserved,now=new Date()) {
  let counted=records;
  if (reserved) {
    const changed='This handoff has changed or was already used. Check Tracker before continuing.';
    const matches=records.filter(item=>item.pack?.jobId===reserved.jobId || isTracked(job,[item]));
    const [item]=matches;
    if (matches.length!==1 || item.title!==job.title || item.company!==job.company ||
        item.url!==job.applyUrl || item.status!=='Ready for review' || !outstandingReview(item) ||
        reserved.baseId!==baseId || reserved.sourceUrl!==job.applyUrl ||
        localDateKey(new Date(reserved.at))!==localDateKey(now)) throw new Error(changed);
    try {
      const pack=validatePack(item.pack);
      const events=validateTimeline(item.timeline);
      if (!pack || JSON.stringify(pack)!==JSON.stringify(reserved) || events.at(-1)?.kind!=='review') throw new Error(changed);
    } catch { throw new Error(changed); }
    counted=records.filter(other=>other!==item);
  }
  // Opening the same job twice is one application, not a second one that
  // uses up the day's limit. Its draft is waiting in Tracker.
  if (!reserved && records.some(item=>item.pack && isTracked(job,[item]) && outstandingReview(item) && !isLocalPreparation(item)))
    throw new Error('You already have a draft of this job in Tracker. Open Tracker and continue from there.');
  if (appliedBefore(job,records))
    throw new Error('This job is already in Tracker. It may already have been sent. Check its status before continuing.');
  const {reason}=guard(counted,settings,now,job.company);
  if (reason) throw new Error(reason);
  const key=companyKey(job.company);
  if (counted.some(row=>row.pack?.baseId && !isLocalPreparation(row) &&
    companyKey(row.company)===key && row.pack.baseId!==baseId))
    throw new Error('A different base resume is on file for this company. Use the same version or review that record in Tracker first.');
}
