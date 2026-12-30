// Presentation only. The send path independently checks the device, job,
// approved file, duplicates and employer form. A bookmark grants no access.
import {employerPath,listingPath} from './employer-path.mjs';
import {oneTapEligible} from './one-tap.mjs';
import {approvedIntakeUrl} from './partner-route.mjs';
import {isExpired} from './jobs.mjs';

export function jobRoute(job,paired,now=Date.now()) {
  if (isExpired(job,now)) return {mode:'closed',priority:0};
  if (paired && oneTapEligible(job)) return {mode:'tap',priority:2};
  if (approvedIntakeUrl(job,now)) return {mode:'review',priority:1};
  const direct=employerPath(job,now);
  if (direct) return {mode:'employer',priority:1,link:direct};
  return {mode:'external',priority:0,link:listingPath(job,now)};
}
