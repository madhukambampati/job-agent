export const interval = 60*60*1000;
export function due(filters, last, now = new Date()) {
  if (filters.hourly!==true || !Number.isFinite(last) || now.getTime()-last < interval) return false;
  const {from,until}=filters;
  if (![from,until].every(t=>typeof t==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t))) return false;
  const time=String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0');
  return from===until || (from<until ? time>=from && time<until : time>=from || time<until);
}
function delay(ms,signal) {
  return new Promise((resolve,reject)=>{
    const cancel=()=>{clearTimeout(timer);reject(signal.reason);};
    const timer=setTimeout(()=>{signal.removeEventListener('abort',cancel);resolve();},ms);
    signal.addEventListener('abort',cancel,{once:true});
  });
}
// Only public feed reads may be retried. Never retry an employer action.
export async function refreshWithRetry(read,signal,report,wait=delay) {
  for(let attempt=1;attempt<=3;attempt++) {
    signal.throwIfAborted();
    try {return await read();}
    catch(error) {
      signal.throwIfAborted();
      if (attempt===3) throw error;
      report(attempt+1);
      await wait(attempt*750,signal);
    }
  }
}
