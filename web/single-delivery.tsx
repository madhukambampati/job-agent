import React,{useEffect,useRef,useState} from 'react';
import {CheckCircle, ArrowUpRight, ShieldCheck, FileText, Send} from 'lucide-react';
import {affectsReview,browserStop,checkSingle,deliverySupported,labels,manualFallback,manualHandoff,sendSingle,singleTarget,singlePack,suggestions} from './lib/single-delivery.mjs';
import {leverDirectory} from './lib/lever-route.mjs';
import {download} from './lib/local.mjs';
import {activeProfileId} from './lib/resume-choice.mjs';
import {readSession} from './lib/auto-session';
import type {validatePack} from './lib/records.mjs';
import type {ApplicationJob} from './apply';
import {ReceiptCheck,type ReceiptItem} from './receipt-check';
import './single-delivery.css';

export type SingleDraft={
  job:ApplicationJob, pack:NonNullable<ReturnType<typeof validatePack>>,
  files:{resume:Blob,letter:Blob}, profile:Record<string,string>,
  answers:{question:string,value:string}[],profileId:string,score:number|null,mode:string,current:()=>boolean,listedPay?:string
};
type Phase='loading'|'review'|'checking'|'sending'|'failed'|'sent'|'unverified';
type Offer={fields:readonly string[],until:number,receiptCheck:boolean,processing:string};
const cleanError=(cause:unknown)=>cause instanceof Error ? cause.message : 'Could not complete the check. Nothing sent.';

export default function SingleDelivery({draft,back}:{draft:SingleDraft,back:()=>void}) {
  const {job,files,pack,mode}=draft;
  const [phase,setPhase]=useState<Phase>('loading');
  const [message,setMessage]=useState('');
  const [offer,setOffer]=useState<Offer>();
  const [values,setValues]=useState<Record<string,string>>({});
  const [attempt,setAttempt]=useState<ReceiptItem>();
  const [receipt,setReceipt]=useState('');
  const [reservation,setReservation]=useState<SingleDraft['pack']>();
  const [invalid,setInvalid]=useState('');
  const busy=useRef(false);
  const completed=useRef(false);
  const dispatched=useRef(false);
  const title=useRef<HTMLHeadingElement>(null);
  const active=useRef<AbortController|null>(null);
  const host=new URL(job.applyUrl).host;
  useEffect(()=>{
    const ctrl=new AbortController();
    active.current=ctrl;
    const fail=(note:string)=>{setPhase('failed');setMessage(note);};
    if (!deliverySupported()) {
      fail(browserStop);
      return;
    }
    function invalidate() {
      // Before sending, revoke stale reviews. Never cancel a POST to force
      // a retry. Once the request leaves, its receipt still matters.
      active.current=null;
      if (!busy.current && !completed.current) {
        ctrl.abort();
        fail('Review expired. Reopen this job to check the current profile and resume.');
      }
    }
    const onStorage=(event:StorageEvent)=>{if (affectsReview(event.key)) invalidate();};
    window.addEventListener('storage',onStorage);
    window.addEventListener('pagehide',invalidate);
    checkSingle(job,ctrl.signal).then(result=>{
      if (ctrl.signal.aborted) return;
      if ('stop' in result) {fail(result.stop??'This job requires manual completion.');return;}
      const next=result as Offer;
      setValues(suggestions(next.fields,draft.profile,draft.answers));
      setOffer(next);setPhase('review');
    }).catch(cause=>{if (!ctrl.signal.aborted) fail(cleanError(cause));});
    return ()=>{
      window.removeEventListener('storage',onStorage);
      window.removeEventListener('pagehide',invalidate);
      // Closing a review must cancel pending checks. An authorized POST that
      // has already left the browser can still return a receipt to Tracker.
      if (!busy.current) ctrl.abort();
      active.current=null;
    };
  },[draft]);
  useEffect(()=>{
    title.current?.focus({preventScroll:true});
    title.current?.closest('dialog')?.scrollTo(0,0);
  },[phase]);
  const [expired,setExpired]=useState(false);
  useEffect(()=>{
    setExpired(false);
    if (!offer || phase!=='review') return;
    const check=()=>setExpired(Date.now()>=offer.until);
    check();
    const timer=window.setTimeout(check,Math.max(0,offer.until-Date.now())+1);
    window.addEventListener('focus',check);
    document.addEventListener('visibilitychange',check);
    return ()=>{
      clearTimeout(timer);
      window.removeEventListener('focus',check);
      document.removeEventListener('visibilitychange',check);
    };
  },[offer,phase]);
  const missing=offer?.fields.filter(key=>!values[key]?.trim())??[];
  const pending=phase==='checking'||phase==='sending';
  const done=phase==='sent'||phase==='unverified';
  const binding=leverDirectory.forIntake(job.applyUrl);
  const manual=phase==='failed' && manualFallback(message) && !!singleTarget(job);
  function manualStep(event:React.MouseEvent,save:boolean) {
    try {
      if (!event.isTrusted || !manual || !draft.current() || activeProfileId()!==draft.profileId)
        throw new Error('Check the profile and job again before continuing.');
      const saved=manualHandoff(job,pack,draft.score,readSession()?.filters,{save,reserved:reservation});
      if (saved) setReservation(saved);
      setInvalid('');
    } catch (cause) {
      event.preventDefault();
      setInvalid(cleanError(cause));
    }
  }
  async function send(event:React.MouseEvent<HTMLButtonElement>) {
    const controller=active.current;
    if (!event.isTrusted || !controller || busy.current || !offer || missing.length || phase!=='review') return;
    if (!navigator.userActivation?.isActive) {
      setInvalid('Choose Send application yourself in the active browser tab.');
      return;
    }
    if (Date.now()>=offer.until) {setExpired(true); busy.current=false; return;}
    try {singlePack(pack,offer.fields,values);}
    catch (error) {setInvalid(cleanError(error));return;}
    busy.current=true;
    try {
      const result=await sendSingle({review:offer,values,pack,files,score:draft.score,signal:controller.signal,
        current:()=>controller===active.current && draft.current() && activeProfileId()===draft.profileId,
        settings:()=>readSession()?.filters,update:(state:Phase)=>{
          if (state==='sending') dispatched.current=true;
          setPhase(state);
        }});
      completed.current=true;
      if (result.status==='sent') {
        setPhase('sent');setReceipt(result.reference);
        setMessage(result.saved?'The employer returned this receipt. Saved with your reviewed files in Tracker.'
          :'The employer confirmed receipt, but Tracker changed or could not save. Keep this reference. Do not send again.');
      } else {
        setAttempt(result.pending);
        setMessage(result.message??'Check for an employer receipt.');
        setPhase('unverified');
      }
    } catch (error) {
      // A storage, lock or rendering error after dispatch cannot prove failure.
      if (dispatched.current) {
        completed.current=true;
        setPhase('unverified');
        setMessage('The outcome is uncertain. Check Tracker for a receipt. Do not submit again.');
      } else {setPhase('failed');setMessage(cleanError(error));}
    }
    finally {busy.current=false;}
  }
  const heading={
    loading:'Checking employer requirements…',review:missing.length?'A few details are missing':'Ready for your approval',
    checking:'Rechecking the job and your limits…',sending:'Sending application…',sent:'Sent',
    unverified:'Submission unverified',failed:'Stopped before sending',
  }[phase];
  return <section className="single-delivery" aria-label="Employer submission">
    <p className="sd-origin"><ShieldCheck size={18}/> {host}</p>
    <h3 role="status" ref={title} tabIndex={-1}>{heading}</h3>
    {phase==='loading' && <p>Checking the public job ID. No documents or personal details have been shared.</p>}
    {message && <p>{message}</p>}
    {receipt && <p className="sd-receipt"><CheckCircle size={18}/> Employer receipt <strong>{receipt}</strong></p>}
    {phase==='unverified' && attempt && <ReceiptCheck item={attempt} saved={reference=>{
      setReceipt(reference);
      setMessage('The employer confirmed this attempt. Saved in Tracker without resending your application.');
      setPhase('sent');
    }}/>}
    {phase==='failed' && <p>Nothing sent. Check Tracker for any earlier attempt.</p>}
    {manual && <div className="sd-docs">
      <strong>Complete this application manually</strong>
      <p>Download the two documents you reviewed. Open the posting, attach your resume and include the letter if the form accepts it. Submit on {job.company}’s site. Record the result in Tracker only after checking the employer’s response.</p>
      <div className="actions">
        <button type="button" onClick={()=>download('Resume.docx',files.resume,files.resume.type)}>Resume DOCX</button>
        <button type="button" onClick={()=>download('Cover-Letter.docx',files.letter,files.letter.type)}>Cover letter DOCX</button>
      </div>
      {reservation ? <p role="status">Documents saved. In Tracker, use “Already submitted?” only after you finish on the employer site.</p> : <>
        <small>Optional · Keep these documents in this browser and count this handoff toward your limits. No screening answers are saved.</small>
        <button type="button" onClick={event=>manualStep(event,true)}>Save documents in Tracker</button>
      </>}
      {invalid && <p role="alert">{invalid}</p>}
    </div>}
    {phase==='review' && offer && <>
      <p>Check each answer. Edits apply to this job only.</p>
      {offer.fields.includes('salary') && draft.listedPay && <p>Posted pay · {draft.listedPay}. Check your expectation. We leave your saved amount unchanged.</p>}
      <div className="sd-fields">
        {offer.fields.map(key=><label key={key}>{labels[key as keyof typeof labels]}
          {!values[key]?.trim() && <small>Required</small>}
          <input value={values[key]??''} aria-label={labels[key as keyof typeof labels]} required maxLength={240}
            autoComplete="off" spellCheck={false} type={key==='email'?'email':key==='tel'?'tel':'text'}
            onChange={event=>{setValues({...values,[key]:event.target.value});setInvalid('');}}/>
        </label>)}
      </div>
      <div className="sd-docs">
        <span><FileText size={17}/> Resume.docx · {mode==='off'?'Original wording':mode}</span>
        <span><FileText size={17}/> Cover-Letter.docx</span>
      </div>
      <p id="sd-processing">{offer.processing==='lever-comments-v1'
        ? 'The employer sends your contact details and resume file to Lever. Your cover letter goes to Lever as plain text in the comments field. Lever does not receive the letter file or its formatting.'
        : 'The employer receives your answers and both DOCX files through its application service.'}</p>
      {offer.receiptCheck && <p>Tracker can check for a delayed receipt in this tab for up to 24 hours. It won’t resend your files.</p>}
      {expired ? <p role="alert">This review expired. Go back to documents and reopen the review. Nothing was sent.</p>
        : <p>Review valid until {new Date(offer.until).toLocaleTimeString()} on this device.</p>}
      <p id="sd-disclosure">Send these answers and both files to <strong>{job.company}</strong> for {job.title} once? You can’t undo this.</p>
      {invalid && <p role="alert">{invalid}</p>}
      <div className="sd-approval">
        <button className="primary" aria-describedby="sd-disclosure sd-processing" type="button" disabled={expired || !!missing.length} onClick={send}><Send size={16}/> Send application</button>
      </div>
    </>}
    {pending && <p>Keep this tab open. If interrupted, check Tracker and the employer’s receipt before taking any other action.</p>}
    <div className="actions">
      {!done && !pending && <button type="button" onClick={back}>Back to documents</button>}
      {manual && <a className="primary" href={binding ? binding.posting+'/apply' : job.applyUrl} onClick={event=>manualStep(event,false)} rel="noopener noreferrer" target="_blank">Open employer posting <ArrowUpRight size={15}/></a>}
      {(phase==='failed'||done) && <a className={manual?'':'primary'} href="/application-tracker/">View in Tracker</a>}
    </div>
  </section>;
}
