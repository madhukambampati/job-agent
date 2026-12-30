import {singleTarget} from './lib/single-delivery.mjs';
import React,{useEffect,useState} from 'react';
import {ArrowRight,ArrowUpRight,Check,Zap} from 'lucide-react';
import {isFollowedOpening,stillCurrent} from './lib/followed-openings.mjs';
import {isExpired} from './lib/jobs.mjs';
import {appliedBefore,apply,applyLabel,cancel,cloudTarget,oneTapKey,pastListeners,recordFor,setupReady} from './lib/one-tap.mjs';
import {rememberTap} from './lib/pending-tap.mjs';
import {useTapResults,checkResults,showAccepted} from './use-tap-results';
import {bridgeStatus} from './use-employer';
import {connectedJob} from '../extension/direct.mjs';
import {jobRoute} from './lib/job-route.mjs';
import './decision-action.css';
import {discardReview} from './lib/reviewed-send.mjs';
import {sendStatus,publicStatus} from './lib/send-status.mjs';
const OwnerReview=React.lazy(()=>import('./owner-review'));
const OwnerQuestions=React.lazy(()=>import('./owner-questions'));

export const cloudNote='Sends your approved original and answers via cloud, even with devices off. Duplicate checks · 10 browser minutes/day.';

// Use the same action on the search card and detail view. The local draft
// path is still available to visitors, without contacting the owner service.
export function JobAction({job,notice,changed,prepare,disabled,detail=false,records=[] as any[]}) {
  const {mode,link}=jobRoute(job,!!oneTapKey());
  if(mode==='closed') return <span>Expired</span>;
  if(mode==='tap') return <OneTapButton job={job} notice={notice} changed={changed}/>;
  const kind=detail?'primary':'apply-card';
  const outcome=(mode==='employer' || mode==='review') && publicStatus(job,records);
  // A review-only intake can still export an unsent draft. A prior attempt
  // or receipt must lead back to Tracker instead of offering a new send.
  const status=mode==='review' && outcome && outcome.startsWith('Draft saved') ? null : outcome;
  if(status) return <div className="decision-action">
    <strong role="status">{status}</strong>
    <a className={kind} href="/application-tracker/">Check application <ArrowRight size={15}/></a>
    {status.startsWith('Draft saved')&&link&&<a className="optional-docs" href={link.url} target="_blank" rel="noopener noreferrer">{link.label} <ArrowUpRight size={15}/></a>}
  </div>;
  if(mode==='review' && singleTarget(job)) return <div className="decision-action">
    <button className={kind} aria-haspopup="dialog" disabled={disabled} onClick={prepare}>Apply <ArrowRight size={16}/></button>
    <small>Review your documents and answers here. Send only after you approve.</small>
  </div>;
  if(mode==='review') return <button type="button" className={kind} disabled={disabled} onClick={prepare}>
    Review application <ArrowRight size={16}/></button>;
  const board=mode==='external';
  if(board) return <div className="decision-action manual-action">
    {link&&<a className={kind+' open-form'} href={link.url} target="_blank" rel="noopener noreferrer">{link.label} <ArrowUpRight size={16}/></a>}
    <small>{link?'Job board listing. Follow the posting to apply.':'No verified form. Documents stay on this device.'}</small>
    <button type="button" className={link?'optional-docs':kind} disabled={disabled} onClick={prepare}>
      Prepare documents <ArrowRight size={15}/></button>
  </div>;
  const assisted=job.directEmployer && link?.kind==='form' && connectedJob(job.applyUrl)?.form===link.url;
  const manual=link?.portal==='Pinpoint' ? 'Pinpoint · Manual only. Opens a blank form. Attach your files and submit there.'
    : 'Apply manually on '+link?.portal+'.'+(assisted?' Desktop Chrome can help with a connected extension.':'');
  return <div className="decision-action manual-action">
    <button type="button" aria-haspopup="dialog" className={kind} disabled={disabled} onClick={prepare}>
      {disabled?'Opening…':'Apply'} <ArrowRight size={16}/></button>
    <small>{assisted && bridgeStatus()==='ready'
      ? 'Chrome autofill available for compatible fields. You review and submit on '+link.portal+'.' : manual}</small>
    {link&&<a className="optional-docs" href={link.url} target="_blank" rel="noopener noreferrer">{link.label} <ArrowUpRight size={15}/></a>}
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
  const [review,setReview]=useState('');
  const [ask,setAsk]=useState('');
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
  if(record && (record.state!=='expired'||record.reviewedDocuments)) return <span className="one-tap-state">
    <a className="one-tap-status" href={record.state==='questions'?'/one-tap/#needs':'/one-tap/#applications'}>{record.state==='submitted'&&<Check size={14}/>}{sendStatus(record)}</a>
    {record.state==='questions'&&<><button onClick={()=>setAsk(record.id)}>Answer questions</button>
      {ask===record.id&&<React.Suspense fallback={<span role="status">Loading questions…</span>}>
        <OwnerQuestions record={record} close={()=>setAsk('')} done={()=>{setAsk('');recheck();}}/>
      </React.Suspense>}</>}
    {record.state==='queued'&&<button onClick={async()=>{try{await cancel(record.id); discardReview(record.key);}catch(reason){notice(reason.message);}await checkResults();}}>Undo</button>}</span>;
  const before:any=appliedBefore(job);
  const send=async (again:boolean,documents?:any)=>{
    if(!jobs || sending.has(key) || !oneTapKey()) return;
    if(!stillOpen() || isExpired(job) || (isFollowedOpening(job) && !stillCurrent(job))){notice('That selection expired. Choose the job again.');return;}
    if(!setupReady()){rememberTap(job);location.assign('/profile/#resume');return;}
    sending.add(key);tell();
    try {
      const next=await apply(job,again,[],documents);
      setReview('');
      showAccepted(next);
      applied?.();
      notice('Applying to '+job.company+'. You can close the site. Tracker will show the result.');
    } catch(reason) {
      await checkResults();
      if(documents) throw reason;
      notice(reason.message);
    } finally {sending.delete(key);tell();}
  };
  if(before?.kind!=='same' && !(ready??=setupReady())) return <div className="decision-action">
    <a className="primary one-tap" href="/profile/#resume" onClick={()=>rememberTap(job)}>Complete profile <ArrowRight size={16}/></a>
    <small>Confirm your resume and answers first. Setup does not submit an application.</small>
  </div>;
  if(!jobs) return <span className="one-tap-state">Checking applications…</span>;
  const preview=<><button type="button" className="review-send" aria-haspopup="dialog" disabled={busy} onClick={()=>setReview(key)}>
      Review before sending</button>
    {review===key&&<React.Suspense fallback={<span role="status">Opening review…</span>}>
      <OwnerReview job={job} close={()=>setReview('')} again={!!before} send={files=>send(!!before,files)}/>
    </React.Suspense>}</>;
  if(before) return <div className="decision-action"><span className="one-tap-state">
    <a className="one-tap-status" href="/one-tap/#applied"><Check size={14}/>{before.kind==='same'?'Already applied':'Same title applied'}<small>{[applyLabel(before.entry.source),before.entry.date].filter(Boolean).join(' · ')}</small></a>
    {before.kind==='similar'&&<button disabled={busy} onClick={()=>void send(true)}>Apply anyway</button>}</span>
    {before.kind==='similar'&&<><small>{cloudNote}</small>{preview}</>}</div>;
  return <div className="decision-action"><button className="primary one-tap" disabled={busy} onClick={()=>void send(false)}><Zap size={14}/> Apply</button>
    <small>{cloudNote}</small>{preview}</div>;
}
