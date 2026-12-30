export const interval = 60*60*1000;
export function validZone(zone) {
  if (zone==='local') return true;
  if (typeof zone!=='string' || zone.length>80 || !/^[\w+/-]+$/.test(zone)) return false;
  try { new Intl.DateTimeFormat('en',{timeZone:zone}); return true; }
  catch { return false; }
}
export function due(filters, last, now = new Date()) {
  if (filters.hourly!==true || !Number.isFinite(last) || now.getTime()-last < interval) return false;
  const {from,until}=filters;
  if (![from,until].every(t=>typeof t==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t))) return false;
  const zone=filters.timeZone ?? 'local';
  if (!validZone(zone) || !Number.isFinite(now.getTime())) return false;
  // Use the selected clock for the window and elapsed time for the interval.
  // This avoids double scans when local clocks change at the end of DST.
  const time=new Intl.DateTimeFormat('en-GB',{timeZone:zone==='local'?undefined:zone,
    hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now);
  return from===until || (from<until ? time>=from && time<until : time>=from || time<until);
}
function delay(ms,signal) {
  return new Promise((resolve,reject)=>{
    const cancel=()=>{clearTimeout(timer);reject(signal.reason);};
    const timer=setTimeout(()=>{signal.removeEventListener('abort',cancel);resolve();},ms);
    signal.addEventListener('abort',cancel,{once:true});
  });
}
// A blocked or broken local matcher cannot be repaired by downloading the
// same public feed again. Never expose a worker error or a resume in the UI.
export class QueueMatcherError extends Error {
  constructor() {
    super('The review queue couldn’t run matching in this browser. Reload in a full browser tab or review a job individually. No applications were sent.');
  }
}
// Only public feed reads may be retried. Never retry an employer action.
export async function refreshWithRetry(read,signal,report,wait=delay) {
  for(let attempt=1;attempt<=3;attempt++) {
    signal.throwIfAborted();
    try {return await read();}
    catch(error) {
      signal.throwIfAborted();
      if (error instanceof QueueMatcherError || attempt===3) throw error;
      report(attempt+1);
      await wait(attempt*750,signal);
    }
  }
}
