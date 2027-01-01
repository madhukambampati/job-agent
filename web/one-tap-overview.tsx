import React,{useEffect,useState} from 'react';
import {ArrowRight,CheckCircle2,CircleAlert,LoaderCircle,MessageCircleQuestion,Pause,Play,Zap} from 'lucide-react';
import {groupOf,pastJobs,refresh} from './lib/one-tap.mjs';
import {autoPause,autoStatus} from './lib/one-tap-boards.mjs';
import {sendStatus} from './lib/send-status.mjs';
import './one-tap.css';

const day=at=>new Date(at).toLocaleDateString(undefined,{month:'short',day:'numeric'});
export function ApplyTiles({jobs}) {
  const count=group=>jobs.filter(job=>groupOf(job)===group).length;
  // A duplicate block can also represent an attempt with no receipt.
  const uncertain=new Set(jobs.filter(job=>job.state==='unconfirmed'||job.attempted||
    (job.state==='submitted'&&groupOf(job)!=='applied')).map(job=>job.key));
  const applied=pastJobs().filter(row=>row.source!=='Submission unverified'&&!uncertain.has(row.key)).length;
  const tiles=[['Applied',applied,CheckCircle2,'applied'],['In progress',count('progress'),LoaderCircle,'progress'],
    ['Needs you',count('needs'),MessageCircleQuestion,'needs'],['Failed',count('failed'),CircleAlert,'failed']] as const;
  return <section className="ck-metrics" aria-label="Application status">{tiles.map(([text,value,Icon,spot])=>
    <a key={spot} href={'/one-tap/#'+spot}><Icon size={36} aria-hidden="true"/><div>{text}<strong>{value}</strong></div></a>)}</section>;
}

// Dashboard part for the owner's connected devices.
export default function ApplyOverview() {
  const [jobs,setJobs]=useState<any[]|null>(null); const [auto,setAuto]=useState<any>(null); const [busy,setBusy]=useState(false); const [message,setMessage]=useState('');
  useEffect(()=>{
    let live=true;
    const load=()=>{if(document.visibilityState!=='visible') return;
      Promise.all([refresh(),autoStatus()]).then(([list,status])=>{if(live){setJobs(list);setAuto(status);setMessage('');}},reason=>{if(live) setMessage(reason.message);});};
    load();const timer=setInterval(load,30_000);document.addEventListener('visibilitychange',load);
    return ()=>{live=false;clearInterval(timer);document.removeEventListener('visibilitychange',load);};
  },[]);
  const toggle=async()=>{setBusy(true);setMessage('');try{setAuto(await autoPause(!auto.paused));setJobs(await refresh());}catch(reason){setMessage(reason.message);}finally{setBusy(false);}};
  const recent=(jobs??[]).slice().sort((a,b)=>b.updated-a.updated).slice(0,5);
  return <>{jobs&&<ApplyTiles jobs={jobs}/>}
    <section className="ck-panel ot-overview"><h2><Zap size={19}/>Apply <a href="/one-tap/">View jobs <ArrowRight size={15}/></a></h2>
      {message&&<p role="alert">{message}</p>}
      {!jobs&&!message&&<p role="status">Loading…</p>}
      {auto&&<div className="ck-event"><div><b>Auto-apply: {!auto.on?'off':auto.paused?'paused':'on'}</b>
        <small>{!auto.on?'Set it up once and it applies to new matching jobs by itself.':auto.paused?'Nothing is checked or sent.':
          (auto.ask?'Asks you first · ':'')+'Up to '+auto.perDay+' a day · '+auto.next.length+(auto.next.length===1?' job next':' jobs next')+(auto.checked?' · Last check '+new Date(auto.checked).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'')}</small></div>
        {auto.on?<button disabled={busy} onClick={()=>void toggle()}>{auto.paused?<><Play size={15}/> Resume</>:<><Pause size={15}/> Pause</>}</button>:<a href="/one-tap/">Set up</a>}</div>}
      {recent.map(job=><div className="ck-event" key={job.id}><div><b>{job.title}</b><small>{job.company} · {job.laptop&&job.state==='queued'?'Waiting for your laptop':sendStatus(job)}{job.auto?' · Auto-apply':''}{job.match!=null?' · '+job.match+'% match':''}</small></div><time>{day(job.updated)}</time></div>)}
      {jobs&&!recent.length&&<p>No applications yet. Open <a href="/jobs/canada/">Jobs</a> to start.</p>}
    </section></>;
}
