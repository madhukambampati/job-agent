import React,{useEffect,useState} from 'react';
import {ArrowRight,ArrowUpRight,Check,Zap} from 'lucide-react';
import {isFollowedOpening,stillCurrent} from './lib/followed-openings.mjs';
import {isExpired} from './lib/jobs.mjs';
import {active,appliedBefore,apply,applyLabel,cancel,cloudTarget,manualForm,oneTapEligible,oneTapKey,pastListeners,recordFor,setupReady,states} from './lib/one-tap.mjs';
import {rememberTap} from './lib/pending-tap.mjs';
import {useTapResults,checkResults,showAccepted} from './use-tap-results';
import {jobRoute} from './lib/job-route.mjs';
import './decision-action.css';

export const cloudNote='Submits your resume and answers via cloud, even with devices off. Duplicate checks · 10 browser minutes/day.';

// Use the same action on the search card and detail view. The local draft
// path is still available to visitors, without contacting the owner service.
export function JobAction({job,notice,changed,prepare,disabled,detail=false}) {
  const {mode,link}=jobRoute(job,!!oneTapKey());
  if(mode==='closed') return <span>Expired</span>;
  if(mode==='tap') return <OneTapButton job={job} notice={notice} changed={changed}/>;
  const kind=detail?'primary':'apply-card';
  if(mode==='review') return <button type="button" className={kind} disabled={disabled} onClick={prepare}>
    Review application <ArrowRight size={16}/></button>;
  // Following a public link opens just that URL. It cannot save, transmit
  // documents, grant permission to autofill or change an application status.
  const board=mode==='external';
  const docs=<button type="button" className={link?'optional-docs':kind} disabled={disabled} onClick={prepare}>
    Prepare documents <ArrowRight size={15}/></button>;
  return <div className="decision-action manual-action">
    {link && <a className={kind+' open-form'} href={link.url} target="_blank" rel="noopener noreferrer">{link.label} <ArrowUpRight size={16}/></a>}
    <small>{board ? (link?'Job board listing. Follow the posting to apply.':'No verified form. Documents stay on this device.')
      : manualForm(job) ? 'Apply manually. The desktop extension can help fill supported fields.'
      : 'Submit on '+link?.portal+'. Your documents stay here until you attach them.'}</small>
    {import.meta.env.VITE_OWNER_SIGN_IN==='true' && !oneTapKey() && oneTapEligible(job) &&
      <a href="/profile/#owner" onClick={()=>rememberTap(job)}>Site owner · Enable Apply</a>}
    {(detail || board) && docs}
  </div>;
}

// Both copies of a job (card and detail) share one in-flight action.
const sending=new Set<string>();
const listeners=new Set<()=>void>();
const tell=()=>listeners.forEach(run=>run());
pastListeners.add(tell);
// Avoid parsing the complete saved resume for every rendered job. Recheck
// on device storage changes and always validate again before sending.
let ready:boolean|undefined;
function checkSetup(){ready=undefined;tell();}
function onStorage(event:StorageEvent) {
  if(!event.key || ['careerkit:oneTap','careerkit:oneTapResume','careerkit:oneTapKey','careerkit:profiles','careerkit:profile','careerkit:resumes','careerkit:defaultResumeId'].includes(event.key)) checkSetup();
}

export function OneTapButton({job,notice,changed,applied=undefined as undefined|(()=>void),stillOpen=()=>true}) {
  const [,draw]=useState(0);
  const key=cloudTarget(job.applyUrl)?.key??'';
  const {jobs,error,again:recheck}=useTapResults(!!key);
  const busy=sending.has(key);
  const change=React.useRef(changed);
  change.current=changed;
  useEffect(()=>{
    const run=()=>draw(n=>n+1);
    listeners.add(run);
    if(listeners.size===1) {
      window.addEventListener('storage',onStorage);
      window.addEventListener('pageshow',checkSetup);
    }
    return ()=>{listeners.delete(run);if(!listeners.size){
      window.removeEventListener('storage',onStorage);window.removeEventListener('pageshow',checkSetup);ready=undefined;
    }};
  },[]);
  useEffect(()=>{if(jobs && recordFor(job,jobs)) change.current();},[jobs]);
  if(!key||!oneTapKey()) return null;
  const record=recordFor(job,jobs??[]);
  if(error) return <span className="one-tap-state"><span role="status">Status unavailable</span>
    <button onClick={recheck}>Check status</button></span>;
  if(record && record.state!=='expired') return <span className="one-tap-state">
    <a className="one-tap-status" href={record.state==='questions'?'/one-tap/#needs':'/one-tap/#applications'}>{record.state==='submitted'&&<Check size={14}/>}{active(record.state)?'Applying… ':''}{states[record.state]}</a>
    {record.state==='queued'&&<button onClick={async()=>{try{await cancel(record.id);}catch(reason){notice(reason.message);}await checkResults();}}>Undo</button>}</span>;
  const before:any=appliedBefore(job);
  const send=async again=>{
    if(!jobs || sending.has(key) || !oneTapKey()) return;
    if(!stillOpen() || isExpired(job) || (isFollowedOpening(job) && !stillCurrent(job))){notice('That selection expired. Choose the job again.');return;}
    if(!setupReady()){rememberTap(job);location.assign('/profile/#resume');return;}
    sending.add(key);tell();
    try {
      const next=await apply(job,again);
      showAccepted(next);
      applied?.();
      notice('Applying to '+job.company+'. You can close the site. Tracker will show the result.');
    } catch(reason) {
      notice(reason.message);
      await checkResults();
    } finally {sending.delete(key);tell();}
  };
  if(before?.kind!=='same' && !(ready??=setupReady())) return <div className="decision-action">
    <a className="primary one-tap" href="/profile/#resume" onClick={()=>rememberTap(job)}>Complete profile <ArrowRight size={16}/></a>
    <small>Confirm your resume and answers first. Setup does not submit an application.</small>
  </div>;
  if(!jobs) return <span className="one-tap-state">Checking applications…</span>;
  if(before) return <div className="decision-action"><span className="one-tap-state">
    <a className="one-tap-status" href="/one-tap/#applied"><Check size={14}/>{before.kind==='same'?'Already applied':'Same title applied'}<small>{[applyLabel(before.entry.source),before.entry.date].filter(Boolean).join(' · ')}</small></a>
    {before.kind==='similar'&&<button disabled={busy} onClick={()=>void send(true)}>Apply anyway</button>}</span>
    {before.kind==='similar'&&<small>{cloudNote}</small>}</div>;
  return <div className="decision-action"><button className="primary one-tap" disabled={busy} onClick={()=>void send(false)}><Zap size={14}/> Apply</button>
    <small>{cloudNote}</small></div>;
}
