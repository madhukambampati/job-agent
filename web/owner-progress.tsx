import React,{useEffect,useRef} from 'react';
import {createPortal} from 'react-dom';
import {X,CheckCircle,ArrowUpRight} from 'lucide-react';
import {cloudTarget,active} from './lib/one-tap.mjs';
import {confirmedCloud,sendStatus} from './lib/send-status.mjs';
import {Questions} from './owner-questions';
import {CompletedForm} from './completed-form';
import {FinishByHand,humanCheck} from './finish-by-hand';
import './owner-progress.css';

const help:Record<string,string>={
  queued:'Waiting for the private service to open the form. You can cancel while it is queued.',
  running:'Checking the form, filling supported fields and attaching the documents you approved.',
  submitting:'The service has reserved this attempt and is checking for a receipt. Do not apply again.',
  questions:'Nothing submitted yet. Answer the missing questions for this job to continue.',
  review:'The form is filled and waiting for you. Nothing is submitted until you approve it.',
  login:'Sign in on the employer site. You’ll need to complete the form there.',
  captcha:'A human check stopped this attempt. Complete the form on the employer site.',
  code:'A verification code is required. Complete verification and the application on the employer site.',
  manual:'The employer requires a personal decision or an unsupported field. Review the form yourself.',
  attachment:'The form could not accept the selected documents. It may have no place for a cover letter. Open Applications to try again without it.',
  unavailable:'Could not open this form. Check the employer listing for availability.',
  refused:'The employer refused this application. Contact the employer if you need clarification.',
  changed:'The form changed. Check the new requirements on the employer site.',
  invalid:'The form rejected a value. Check your answers on the employer site.',
  repeat:'You may already have applied. Check your previous applications before deciding.',
  expired:'The request expired before it could start.',
  closed:'This posting is closed.',
};

// The dialog observes the actual worker entry. No timer advances a phase and
// closing the dialog does not turn a remote job into a local cancellation.
export default function OwnerProgress({record,close,refresh,undo,error}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const heading=useRef<HTMLHeadingElement>(null);
  const target=cloudTarget(record.url);
  const confirmed=confirmedCloud(record);
  const unknown=!confirmed && (record.state==='submitted'||record.state==='unconfirmed'||record.attempted);
  const stopped=!active(record.state)&&!confirmed&&!unknown;
  const needsAnswers=stopped&&record.state==='questions'&&!error&&record.questions?.length>0 &&
    !record.questions.some(q=>q.type==='file');
  const checked=!error&&humanCheck(record);
  const manual=stopped&&!checked&&!needsAnswers&&target?.key===record.key&&
    ['questions','captcha','login','manual','attachment','code','changed','invalid','unavailable'].includes(record.state);
  useEffect(()=>{
    const element=dialog.current!;
    element.showModal();
    return ()=>element.close();
  },[]);
  useEffect(()=>{heading.current?.focus();},[record.id,record.state]);
  return createPortal(<dialog className="apply-sheet send-progress" ref={dialog} aria-label="Application progress"
    onCancel={event=>{event.preventDefault();close();}} spellCheck={false}>
    <header className="sheet-head">
      <div><span className="eyebrow">{target?.provider==='ashby'?'Ashby':'Greenhouse'} · {record.company}</span>
        <h2>{record.title}</h2></div>
      <button type="button" aria-label="Close progress" className="icon" onClick={close}><X size={18}/></button>
    </header>
    <section aria-live="polite">
      <h3 ref={heading} tabIndex={-1}>{error?'Status unavailable':sendStatus(record)}</h3>
      {error?<p>Check the status again before taking action. Closing this window does not cancel a send.</p>
        :confirmed?<p><CheckCircle size={18}/> Receipt page observed on {target?.provider==='ashby'?'Ashby':'Greenhouse'} · <time>{new Date(record.updated).toLocaleString()}</time></p>
        :checked?<FinishByHand job={record}/>
        :unknown?<p>We could not verify receipt for this posting. Check the employer portal or your email. This attempt will not be repeated.</p>
        :<p>{record.state==='questions'&&!needsAnswers?'An additional file or unsupported answer is required. Complete the form yourself.':help[record.state]}</p>}
    </section>
    {record.state==='review'&&!error&&<CompletedForm key={record.form} record={record} done={refresh}/>}
    {needsAnswers&&<Questions key={record.id} record={record} done={refresh}/>}
    <div className="actions">
      {(active(record.state)||error)&&<button type="button" onClick={refresh}>Check status</button>}
      {!error&&record.state==='queued'&&<button type="button" onClick={undo}>Undo</button>}
      {!error&&(record.state==='review'||record.held)&&<button type="button" onClick={undo}>Cancel application</button>}
      {!error&&target&&manual&&<a href={target.url} rel="noreferrer noopener" target="_blank">Open employer form <ArrowUpRight size={16}/></a>}
      {(confirmed||unknown)&&<><a className="primary" href="/application-tracker/">View in Tracker</a>
        <a href="/application-tracker/#inbox">Check Inbox</a></>}
      {!needsAnswers&&!confirmed&&!unknown&&<a href="/one-tap/#applications">Applications</a>}
    </div>
  </dialog>,document.body);
}
