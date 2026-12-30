import {useEffect,useState,useSyncExternalStore} from 'react';
import {active,oneTapKey,refresh,watchDevice} from './lib/one-tap.mjs';

// One status request per screen, even with a list and a detail pane. This
// observer can read outcomes. It never calls Apply or retries a submission.
const empty={jobs:null as any[]|null,error:''};
let state=empty;
const observers=new Set<()=>void>();
let timer:number|undefined,reading=false,dirty=false,revision=0;
const snapshot=()=>state;
const idle=()=>empty;
const ignore=()=>()=>{};
function publish(next:typeof state) {
  state=next;
  for(const update of observers) update();
}
function schedule() {
  window.clearTimeout(timer);
  if(observers.size && oneTapKey() && document.visibilityState==='visible' && state.jobs?.some(job=>active(job.state))) {
    timer=window.setTimeout(checkResults,state.error ? 20000 : 6000);
  }
}

export async function checkResults() {
  if(!observers.size || !oneTapKey()) return;
  if(reading){dirty=true;return;}
  const before=revision;
  reading=true;
  try {
    // Viewing Tracker only receives results. Never upload the local history here.
    const jobs=await refresh({shareTracker:location.pathname.replace(/\/$/,'')!=='/application-tracker'});
    if(before===revision) publish({jobs,error:''});
  } catch(reason) {
    if(before===revision) publish({...state,error:reason.message});
  } finally {
    reading=false;
    if(dirty){dirty=false;void checkResults();}
    else schedule();
  }
}
export function showAccepted(record) {
  // A GET begun before queue admission must not roll the card back to Apply.
  revision++;
  publish({jobs:[record,...(state.jobs??[]).filter(job=>job.key!==record.key)],error:''});
  schedule();
}
function visible(){
  if(document.visibilityState==='visible') void checkResults();
  else window.clearTimeout(timer);
}
function storage(event:StorageEvent) {
  if(!event.key || event.key==='careerkit:oneTapKey'){
    revision++;
    publish(empty);
    visible();
  } else if(event.key==='careerkit:oneTapJobs') visible();
}
function subscribe(observer:()=>void) {
  observers.add(observer);
  if(observers.size===1) {
    document.addEventListener('visibilitychange',visible);
    window.addEventListener('online',visible);
    window.addEventListener('storage',storage);
    void checkResults();
  }
  return ()=>{
    observers.delete(observer);
    if(observers.size) return;
    revision++;
    state=empty;
    window.clearTimeout(timer);
    document.removeEventListener('visibilitychange',visible);
    window.removeEventListener('online',visible);
    window.removeEventListener('storage',storage);
  };
}

export function useTapResults(enabled:boolean,turn=0) {
  const device=useSyncExternalStore(watchDevice,oneTapKey);
  const on=enabled&&!!device;
  const current=useSyncExternalStore(on?subscribe:ignore,on?snapshot:idle);
  const [message,setError]=useState('');
  const again=()=>{setError('');void checkResults();};
  useEffect(()=>{if(on&&turn) again();},[on,turn]);
  return {...current,error:message||current.error,setError,again};
}
