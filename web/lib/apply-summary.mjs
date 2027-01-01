import {active,states} from '../../cloud/request.mjs';
import {confirmedCloud,mailedReceipt} from './send-status.mjs';
import {groupOf} from './one-tap.mjs';

const systems = {greenhouse:'Greenhouse',ashby:'Ashby',lever:'Lever',workday:'Workday'};

// Counts for each application system, from the saved outcomes only. A receipt
// email or the employer's own page confirms an application, nothing else does.
export function applySummary(jobs) {
  const rows = new Map();
  for (const job of jobs) {
    const system = systems[String(job.key ?? '').split(':')[0]];
    if (!system) continue;
    const row = rows.get(system) ?? {system,total:0,confirmed:0,unconfirmed:0,needs:0,failed:0,open:0};
    rows.set(system,row); row.total++;
    if (confirmedCloud(job) || mailedReceipt(job)) row.confirmed++;
    else if (job.attempted || ['submitted','unconfirmed','submitting'].includes(job.state)) row.unconfirmed++;
    else if (active(job.state)) row.open++;
    else row[groupOf(job) === 'failed' ? 'failed' : 'needs']++;
  }
  return [...rows.values()].sort((a,b) => b.total-a.total);
}

// The states an application went through, with the time of each.
export const stateLog = job => (Array.isArray(job.log) ? job.log : []).flatMap(entry =>
  Array.isArray(entry) && Object.hasOwn(states,entry[0]) && Number.isSafeInteger(entry[1]) ? [{state:entry[0],at:entry[1]}] : []);
