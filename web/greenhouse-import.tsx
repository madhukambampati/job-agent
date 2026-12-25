import React,{useEffect,useId,useRef,useState} from 'react';
import {greenhouseRequest} from './lib/greenhouse.mjs';
import './greenhouse-import.css';
import type {ApplicationJob} from './apply';
import type {PublicQuestion} from './candidate-form';

const failure='Could not reach Greenhouse. Open the posting and use the extension or paste its description.';

// Bound user-triggered reads even when several queue rows are visible.
let inFlight:Worker|null=null;
let queueCooldown=0;

type Props={
  quick?:boolean,
  job:ApplicationJob, ready:boolean, disabled:boolean, reading:boolean,
  setReading:(reading:boolean)=>void,
  receive:(text:string,validUntil:number|null,questions?:PublicQuestion[])=>void
};

export function QuickLookup({job,receive}:Pick<Props,'job'|'receive'>) {
  const [reading,setReading]=useState(false);
  if (!greenhouseRequest(job)) return null;
  return <GreenhouseImport quick job={job} ready disabled={false} reading={reading}
    setReading={setReading} receive={receive}/>;
}

export default function GreenhouseImport({job,ready,disabled,reading,setReading,receive,quick}:Props) {
  const disclosure=useId();
  const [problem,setProblem]=useState('');
  const [withQuestions,setWithQuestions]=useState(false);
  const active=useRef<{worker:Worker,timer:number}|null>(null);
  function stop() {
    const task=active.current;
    if(!task) return;
    active.current=null;
    clearTimeout(task.timer);
    task.worker.terminate();
    if(inFlight===task.worker) inFlight=null;
  }
  useEffect(()=>stop,[job.applyUrl]);
  function read(event:React.MouseEvent<HTMLButtonElement>) {
    // No effects, timers, feed updates or extension messages initiate a lookup.
    if(!event.isTrusted || disabled || reading || active.current) return;
    if (inFlight) {setProblem('Finish the current job lookup first.');return;}
    if (quick && Date.now()<queueCooldown) {
      setProblem('Please wait '+Math.ceil((queueCooldown-Date.now())/1000)+' seconds before another lookup.');return;
    }
    const posting=greenhouseRequest(job);
    if(!posting) {setProblem('Check the original posting. This listing may have expired.');return;}
    setReading(true);setProblem('');
    function fail(text:string) {
      stop();setReading(false);setProblem(text);
    }
    try {
      const worker=new Worker(new URL('./lib/greenhouse-worker.ts',import.meta.url),{type:'module'});
      const timer=window.setTimeout(()=>fail('Greenhouse took too long to respond. Open the posting or try later.'),15000);
      active.current={worker,timer};
      inFlight=worker;
      if (quick) queueCooldown=Date.now()+2000;
      worker.onerror=event=>{event.preventDefault();if(active.current?.worker===worker)fail(failure);};
      worker.onmessage=({data})=>{
        if(active.current?.worker!==worker) return;
        if(typeof data?.error==='string') {
          if(quick && /limiting requests/.test(data.error)) queueCooldown=Date.now()+60000;
          fail(data.error);return;
        }
        if(typeof data?.description!=='string' || !data.description.trim() || !greenhouseRequest(job) ||
           !(data.validUntil===null || Number.isFinite(data.validUntil) && data.validUntil>Date.now())) {
          fail('This posting may have changed. Check the employer’s page.');return;
        }
        stop();setReading(false);receive(data.description,data.validUntil,withQuestions ? data.questions : []);
      };
      worker.postMessage(withQuestions ? {posting,withQuestions:true} : posting);
    } catch {fail(failure);}
  }

  return <div className={quick?'quick-import':'connected-import gh-import'}>
    {quick ? <small id={disclosure}>Greenhouse sees this job request, site origin, IP and browser details. Your resume stays here. Keep the public text in this tab for up to 24 hours.</small> : <>
    <strong>{ready?'Your resume is ready':'Get the job description'}</strong>
    <p id={disclosure}>Greenhouse will see this job request, AspirantsForYou’s origin, your IP address and browser information. Your resume and answers stay on this device.</p>
    <label className="check"><input type="checkbox" checked={withQuestions} disabled={reading || disabled}
      onChange={e=>setWithQuestions(e.target.checked)}/> Include public application questions and fill matching answers locally</label></>}
    {reading ? <>
      <p role="status">Loading this posting from Greenhouse…</p>
      <button type="button" onClick={()=>{stop();setReading(false);}}>Cancel lookup</button>
    </> : <button type="button" className="primary" aria-describedby={disclosure} disabled={disabled} onClick={read}>
      {quick?'Load & review from Greenhouse':ready?'Load from Greenhouse & prepare':'Load from Greenhouse'}</button>}
    {problem && <p role="alert">{problem}</p>}
  </div>;
}
