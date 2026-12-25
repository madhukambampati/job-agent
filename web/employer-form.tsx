import React,{useEffect,useRef,useState} from 'react';
import {beginPrefill,formTarget} from './lib/employer-prefill.mjs';
import {readSession} from './lib/auto-session';
import {checkHandoff} from './lib/handoff.mjs';
import {readLocal} from './lib/local.mjs';
import {approvedIntakeUrl} from './lib/partner-route.mjs';
import type {validatePack} from './lib/records.mjs';
import type {ApplicationJob} from './apply';

type Status='opening'|'sending'|'uncertain'|'blocked'|'filled';
export type FormReview={
  target:NonNullable<ReturnType<typeof formTarget>>,
  pack:NonNullable<ReturnType<typeof validatePack>>,
  revision:string, resume:File, letter:File
};

export default function EmployerForm({review,job}:{review:FormReview, job:ApplicationJob}) {
  const {target,pack,revision,resume,letter}=review;
  const once=useRef(false);
  const disconnect=useRef<()=>void>(()=>{});
  const [status,setStatus]=useState<Status>('opening');
  const [ended,setEnded]=useState(false);
  const sent=useRef(false);
  function current() {
    const session=readSession();
    if (document.visibilityState!=='visible' || !session || session.revision!==revision || session.filters.dryRun ||
        Date.parse(target.expires)<=Date.now() || approvedIntakeUrl(job)!==pack.sourceUrl) return false;
    checkHandoff(readLocal('tracker',[]),job,session.filters,pack.baseId,pack);
    return true;
  }
  function close() {
    disconnect.current();
    setEnded(true);
    setStatus(sent.current?'uncertain':'blocked');
  }
  useEffect(()=>{
    const timeout=setTimeout(()=>{if (!once.current) close();},15000);
    return ()=>{clearTimeout(timeout);disconnect.current();};
  },[]);
  function load(frame:HTMLIFrameElement) {
    // A navigation or a failed acknowledgement is never an instruction
    // to fill again. Keep a potential employer confirmation visible.
    if (once.current) {
      disconnect.current();
      setStatus(sent.current?'uncertain':'blocked');
      return;
    }
    once.current=true;
    disconnect.current=beginPrefill(frame,target,{attempt:pack.jobId,profile:pack.profile,resume,letter},current,
      (next:Status)=>{if(next==='sending') sent.current=true;setStatus(next);});
  }
  return <section className="partner-form" aria-label="Employer review">
    <h3>{target.company} · {target.job}</h3>
    <small>{target.origin}</small>
    <p role="status">{status==='opening'?'Checking the employer’s form…'
      : status==='sending'?'Filling contact details and attaching both files…'
      : status==='filled'?'Form filled. Check both files and all details. Only you can submit on the employer’s form.'
      : status==='blocked'?'Form unavailable. No details shared. Check the saved application before continuing manually.'
      : 'Check the employer’s form or receipt. AspirantsForYou will not repeat the transfer or assume submission.'}</p>
    {!ended && status!=='blocked' && <>
      <iframe title={'Application on '+target.origin} sandbox="allow-scripts allow-forms allow-same-origin"
        referrerPolicy="no-referrer" src={target.url} onLoad={event=>load(event.currentTarget)}/>
      <button onClick={close}>{sent.current?'Close employer form':'Cancel fill'}</button>
    </>}
    <a href={pack.sourceUrl} target="_blank" rel="noopener noreferrer">View original posting</a>
  </section>;
}
