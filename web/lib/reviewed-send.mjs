// A paused application may outlive the Jobs page. Keep the exact reviewed
// bytes only in this tab, never in an application record or a synced backup.
const prefix='careerkit:reviewed-send:';
const lifetime=60*60*1000;
const missing='The reviewed documents are unavailable or the approved profile changed. Nothing was sent. Finish on the employer form, or remove this stopped request and review the job again.';

// Saved answers are compared one by one in apply, so remembering a new one
// does not cancel another job that waits for its own answers.
export async function documentBinding(device,{answers,...setup},resume,key) {
  const bytes=new TextEncoder().encode(JSON.stringify([device,setup,resume,key]));
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join('');
}
// Match the employer planner's normalization. A fresh, explicit answer
// takes precedence over an older bank entry even if punctuation changed.
export function newestAnswers(...groups) {
  const unique=new Map();
  for(const item of groups.flat()) {
    const label=item.question.normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/[^\p{L}\p{N}+#']+/gu,' ').trim();
    if(!unique.has(label)) unique.set(label,item);
  }
  return [...unique.values()];
}
export function clearReviews() {
  try {
    for(const name of Object.keys(sessionStorage)) if(name.startsWith(prefix)) sessionStorage.removeItem(name);
  } catch { /* No tab storage. */ }
}
function read(key) {
  try {
    const entry=JSON.parse(sessionStorage.getItem(prefix+key)??'null');
    if(entry?.until>Date.now() && entry.until<=Date.now()+lifetime) return entry;
    sessionStorage.removeItem(prefix+key);
  } catch { /* Fail closed when storage is unavailable. */ }
  return null;
}
export function rememberReview(key,documents) {
  try {
    pruneReviews();
    const prior=sessionStorage.getItem(prefix+key);
    const until=documents.until??Date.now()+lifetime;
    const next=JSON.stringify({...documents,until});
    sessionStorage.setItem(prefix+key,next);
    if(typeof window!=='undefined') window.setTimeout(()=>read(key),Math.max(0,until-Date.now())+10);
    return ()=>{
      try {
        if(sessionStorage.getItem(prefix+key)!==next) return;
        if(prior) sessionStorage.setItem(prefix+key,prior);
        else discardReview(key);
      } catch { discardReview(key); }
    };
  } catch { throw new Error('This tab cannot keep a private copy for follow-up questions. Free some browser storage before sending.'); }
}
export function pruneReviews(jobs=[]) {
  try {
    for(const name of Object.keys(sessionStorage).filter(name=>name.startsWith(prefix))) {
      const key=name.slice(prefix.length);
      const record=jobs.find(item=>item.key===key);
      if(record && !['queued','running','submitting','questions','review','repeat','unavailable','attachment','expired','captcha','code','login','manual','changed','invalid'].includes(record.state)) {
        sessionStorage.removeItem(name);
      } else read(key);
    }
  } catch { /* No tab storage. */ }
}
export function recallReview(record) {
  if(!record.reviewedDocuments) return;
  const entry=read(record.key);
  if(!entry?.binding || !entry.resume?.bytes) throw new Error(missing);
  return entry;
}
export function discardReview(key) {
  try {sessionStorage.removeItem(prefix+key);} catch { /* Already inaccessible. */ }
}
