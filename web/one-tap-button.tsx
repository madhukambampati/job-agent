import React,{useEffect,useState} from 'react';
import {Check,Zap} from 'lucide-react';
import {active,apply,cancel,laptopTarget,oneTapJob,oneTapKey,recordFor,refresh,setupReady,states} from './lib/one-tap.mjs';

// All cards share one status request.
let known:any[]=[],loading:Promise<void>|null=null,loaded=false;
const listeners=new Set<()=>void>();
const tell=()=>listeners.forEach(run=>run());
function load() {
  loading??=refresh().then(jobs=>{known=jobs;loaded=true;tell();},()=>{loaded=true;}).finally(()=>{loading=null;});
  return loading;
}
export function OneTapButton({job,notice,changed,applied=undefined as undefined|(()=>void)}) {
  const [,draw]=useState(0); const [busy,setBusy]=useState(false);
  const usable=oneTapJob(job);
  useEffect(()=>{
    if(!usable) return;
    const run=()=>draw(n=>n+1);listeners.add(run);if(!loaded) void load().then(changed);
    return ()=>{listeners.delete(run);};
  },[usable]);
  if(!usable||!oneTapKey()) return null;
  const record=recordFor(job,known);
  if(record && record.state!=='expired') return <span className="one-tap-state">
    <a className="one-tap-status" href="/one-tap/">{record.state==='submitted'&&<Check size={14}/>}{record.laptop&&record.state==='queued'?'Waiting for your laptop':<>{active(record.state)?'Applying… ':''}{states[record.state]}</>}</a>
    {record.state==='queued'&&<button onClick={async()=>{try{await cancel(record.id);}catch(reason){notice(reason.message);}await load();}}>Undo</button>}</span>;
  return <button className="primary one-tap" disabled={busy} onClick={async()=>{
    if(!setupReady()){location.assign('/one-tap/');return;}
    setBusy(true);
    try{const next=await apply(job);known=[next,...known.filter(item=>item.key!==next.key)];tell();applied?.();
      notice(next.laptop ? 'Sent to your laptop. It opens '+job.company+' when Chrome is running there.' : 'Applying to '+job.company+'. You can close the site. Results appear in 1-tap Apply.');
      setTimeout(()=>void load().then(changed),30_000);
    }catch(reason){notice(reason.message);}finally{setBusy(false);}
  }}><Zap size={14}/> {laptopTarget(job.applyUrl)?'Apply on laptop':'1-tap Apply'}</button>;
}
