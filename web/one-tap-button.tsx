import React,{useEffect,useState} from 'react';
import {ArrowRight,ArrowUpRight,Check,Zap} from 'lucide-react';
import {isFollowedOpening,stillCurrent} from './lib/followed-openings.mjs';
import {active,appliedBefore,apply,cancel,cloudTarget,manualForm,oneTapJob,oneTapKey,pastListeners,recordFor,refresh,setupReady,states} from './lib/one-tap.mjs';
import {rememberTap} from './lib/pending-tap.mjs';
import './decision-action.css';

export const cloudNote='Cloud submission works with devices off. Duplicate checks apply. Free limit of 10 browser minutes a day.';

// Use the same action on the search card and detail view. The local draft
// path is still available to visitors, without contacting the owner service.
export function JobAction({job,notice,changed,prepare,disabled,detail=false}) {
  const form=manualForm(job);
  const kind=detail?'primary':'apply-card';
  if(form) return <div className="decision-action">
    <a className={kind+' open-form'} href={form} target="_blank" rel="noopener noreferrer">Open form <ArrowUpRight size={16}/></a>
    <small>Apply manually. The desktop extension can help fill supported fields.</small>
  </div>;
  if(oneTapJob(job)) return <OneTapButton job={job} notice={notice} changed={changed}/>;
  return <div className="decision-action">
    <button type="button" className={kind} disabled={disabled} onClick={prepare}>Prepare reviewed application <ArrowRight size={16}/></button>
    <small>Review here. Submit on the employer’s site.</small>
  </div>;
}

// All cards share one status request.
let known:any[]=[],loading:Promise<void>|null=null,loaded=false;
const listeners=new Set<()=>void>();
const tell=()=>listeners.forEach(run=>run());
pastListeners.add(tell);
function load() {
  loading??=refresh().then(jobs=>{known=jobs;loaded=true;tell();},()=>{loaded=true;}).finally(()=>{loading=null;});
  return loading;
}
// Avoid parsing the complete saved resume for every rendered job. Recheck
// on device storage changes and always validate again before sending.
let ready:boolean|undefined;
function checkSetup(){ready=undefined;tell();}
function onStorage(event:StorageEvent) {
  if(!event.key || ['careerkit:oneTap','careerkit:oneTapResume','careerkit:oneTapKey'].includes(event.key)) checkSetup();
}

export function OneTapButton({job,notice,changed,applied=undefined as undefined|(()=>void),stillOpen=()=>true}) {
  const [,draw]=useState(0); const [busy,setBusy]=useState(false);
  const usable=Boolean(oneTapKey() && cloudTarget(job.applyUrl));
  useEffect(()=>{
    if(!usable) return;
    const run=()=>draw(n=>n+1);listeners.add(run);if(!loaded) void load().then(changed);
    window.addEventListener('storage',onStorage);
    window.addEventListener('pageshow',checkSetup);
    return ()=>{listeners.delete(run);if(!listeners.size){
      window.removeEventListener('storage',onStorage);window.removeEventListener('pageshow',checkSetup);ready=undefined;
    }};
  },[usable]);
  if(!usable||!oneTapKey()) return null;
  const record=recordFor(job,known);
  if(record && record.state!=='expired') return <span className="one-tap-state">
    <a className="one-tap-status" href="/one-tap/#applications">{record.state==='submitted'&&<Check size={14}/>}{active(record.state)?'Applying… ':''}{states[record.state]}</a>
    {record.state==='queued'&&<button onClick={async()=>{try{await cancel(record.id);}catch(reason){notice(reason.message);}await load();}}>Undo</button>}</span>;
  const before:any=appliedBefore(job);
  const send=async again=>{
    if(!stillOpen() || (isFollowedOpening(job) && !stillCurrent(job))){notice('That selection expired. Choose the job again.');return;}
    if(!setupReady()){rememberTap(job);location.assign('/one-tap/');return;}
    setBusy(true);
    try{const next=await apply(job,again);known=[next,...known.filter(item=>item.key!==next.key)];tell();applied?.();
      notice('Applying to '+job.company+'. You can close the site. Results appear in 1-tap Apply.');
      setTimeout(()=>void load().then(changed),30_000);
    }catch(reason){notice(reason.message);if(reason.past) await load();}finally{setBusy(false);}
  };
  if(before?.kind!=='same' && !(ready??=setupReady())) return <div className="decision-action">
    <a className="primary one-tap" href="/one-tap/" onClick={()=>rememberTap(job)}>Set up 1-tap Apply <ArrowRight size={16}/></a>
    <small>Confirm your resume and answers first. Setup does not submit an application.</small>
  </div>;
  if(before) return <div className="decision-action"><span className="one-tap-state">
    <a className="one-tap-status" href="/one-tap/#applied"><Check size={14}/>{before.kind==='same'?'Already applied':'Same title applied'}<small>{[before.entry.source,before.entry.date].filter(Boolean).join(' · ')}</small></a>
    {before.kind==='similar'&&<button disabled={busy} onClick={()=>void send(true)}>Apply anyway</button>}</span>
    {before.kind==='similar'&&<small>{cloudNote}</small>}</div>;
  return <div className="decision-action"><button className="primary one-tap" disabled={busy} onClick={()=>void send(false)}><Zap size={14}/> 1-tap Apply</button>
    <small>{cloudNote}</small></div>;
}
