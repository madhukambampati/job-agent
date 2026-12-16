import React,{useEffect,useRef,useState} from 'react';
import {greenhouseRequest} from './lib/greenhouse.mjs';
import type {ApplicationJob} from './apply';

const failure='Could not reach Greenhouse. Open the posting and use the extension or paste its description.';

type Props={
  job:ApplicationJob, ready:boolean, disabled:boolean, reading:boolean,
  setReading:(reading:boolean)=>void,
  receive:(text:string,validUntil:number|null)=>void
};

export default function GreenhouseImport({job,ready,disabled,reading,setReading,receive}:Props) {
  const [problem,setProblem]=useState('');
  const active=useRef<{worker:Worker,timer:number}|null>(null);
  function stop() {
    const task=active.current;
    if(!task) return;
    active.current=null;
    clearTimeout(task.timer);
    task.worker.terminate();
  }
  useEffect(()=>stop,[]);
  function read(event:React.MouseEvent<HTMLButtonElement>) {
    // No effects, timers, feed updates or extension messages initiate a lookup.
    if(!event.isTrusted || disabled || reading || active.current) return;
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
      worker.onerror=event=>{event.preventDefault();if(active.current?.worker===worker)fail(failure);};
      worker.onmessage=({data})=>{
        if(active.current?.worker!==worker) return;
        if(typeof data?.error==='string') {fail(data.error);return;}
        if(typeof data?.description!=='string' || !data.description.trim() || !greenhouseRequest(job) ||
           !(data.validUntil===null || Number.isFinite(data.validUntil) && data.validUntil>Date.now())) {
          fail('This posting may have changed. Check the employer’s page.');return;
        }
        stop();setReading(false);receive(data.description,data.validUntil);
      };
      worker.postMessage(posting);
    } catch {fail(failure);}
  }

  return <div className="connected-import gh-import">
    <strong>{ready?'Your resume is ready':'Get the job description'}</strong>
    <p id="gh-disclosure">Greenhouse will see this job request, CareerKit’s origin, your IP address and browser information. Your resume and answers stay on this device.</p>
    {reading ? <>
      <p role="status">Loading this posting from Greenhouse…</p>
      <button onClick={()=>{stop();setReading(false);}}>Cancel lookup</button>
    </> : <button className="primary" aria-describedby="gh-disclosure" disabled={disabled} onClick={read}>
      {ready?'Load from Greenhouse & prepare':'Load from Greenhouse'}</button>}
    {problem && <p role="alert">{problem}</p>}
  </div>;
}
