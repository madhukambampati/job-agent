import React, {useEffect, useState} from 'react';
import {ChartNoAxesColumn, CheckCircle, ChevronDown, FileText, Mail, MessageSquare, ShieldCheck} from 'lucide-react';
import {readLocal} from './lib/local.mjs';
import {progressDetails, validatePack} from './lib/records.mjs';
import {outstandingReview, readTimeline} from './lib/track-job.mjs';
import './apply-steps.css';

export type Step = 'match' | 'drafts' | 'preview' | 'finish';

// Step links navigate the local review. They never open a portal, approve a
// transfer or send an application. The final action stays in the sticky dock.
export function ApplicationSteps({active,ready,approved,opened,direct,paused,go,next}:{
  active:Step, ready:boolean, approved:boolean, opened:boolean, direct:boolean, paused:boolean,
  next?:'Form'|'Listing'|'Find job'|'Tracker',
  go:(step:Step)=>void
}) {
  const steps:[Step,string,typeof FileText][]=[
    ['match','Match',ChartNoAxesColumn],
    ['drafts','Drafts',FileText],
    ['preview','Preview',MessageSquare],
    ['finish',next ?? (opened ? (direct ? 'Outcome' : 'Saved') : paused ? 'Files' : direct ? 'Apply' : 'Save'),CheckCircle],
  ];
  return <ol className="application-steps" aria-label="Application progress">
    {steps.map(([step,label,Icon],i)=><li key={step}>
      <button type="button" aria-current={active===step?'step':undefined}
        aria-label={'Step '+(i+1)+' · '+label}
        disabled={!ready || (step==='finish' && !approved && !next)}
        onClick={()=>go(step)}>
        <Icon size={18} aria-hidden="true"/>{label}
      </button>
    </li>)}
  </ol>;
}

type Answer = {question:string,value:string};
export function HandoffPreview({intake,connected,portal,host,template,resume,letter,answers,paused,webForm}:{
  webForm?:boolean,
  intake:boolean, connected:boolean, portal:string, host:string, template:string, resume:string, letter:string, answers:Answer[], paused:boolean
}) {
  const method=paused ? 'Private preview' : intake ? 'Review for the employer' : connected ? 'Preview for the extension' : portal ? 'Manual handoff' : 'Local copy';
  return <section aria-label="Application preview" className="delivery-preview">
    <div className="delivery-title"><ShieldCheck size={19} aria-hidden="true"/> Final review</div>
    <h3>{method}</h3>
    <p>{paused ? 'Review your files here. No transfer is available.' : webForm
      ? <>Filling the form shares the contact details below and both files with <strong>{host}</strong> immediately. You review and submit there. Screening answers stay here.</> : intake
      ? <>Check both documents and your contact details for <strong>{host}</strong>. The extension requires separate approval before sending. Screening answers stay here.</>
      : connected
      ? <>Review fields on <strong>{host}</strong> before filling. The extension receives these documents, included answers, posting details and review identifiers.</>
      : portal ? <>You’ll upload the documents on <strong>{host}</strong>. This preview stays here unless you share it.</>
      : 'You can save these documents and any included answers in Tracker on this device.'}</p>
    <div className="delivery-files">
      {([['Resume',resume],['Cover-Letter',letter]] as const).map(([label,text])=>
        <details key={label}>
          <summary>
            {label==='Resume'?<FileText size={20} aria-hidden="true"/>:<Mail size={20} aria-hidden="true"/>}
            <span>{connected||intake?label+'.docx':label.replace('-',' ').toLowerCase()+' text'} · {template}</span>
            <ChevronDown size={17} aria-hidden="true"/>
          </summary>
          <pre tabIndex={0}>{text.trim()}</pre>
        </details>)}
    </div>
    {answers.length ? <>
      <h4><MessageSquare size={17} aria-hidden="true"/> Included details · {answers.length}</h4>
      <dl>{answers.map(({question,value},i)=>
        <div key={i}><dt>{question}</dt><dd>{value}</dd></div>)}</dl>
    </>
      : <p>No extra profile fields or screening answers included. Your documents may contain contact details.</p>}
    {connected && <p>The extension may also suggest its saved contact details. Check each field before filling. The employer can read filled values immediately.</p>}
  </section>;
}

// Tracker receives the extension's report in its own tab after user approval.
// Reflect that local write here without granting this sheet receipt privileges
// or asking the applicant to record the same outcome a second time.
export function useHandoffStatus(opened:boolean,jobId:string,url:string,title:string,company:string) {
  const [result,setResult]=useState<{closed:boolean,message:string}|null>(null);
  useEffect(()=>{
    if (!opened || !url) return;
    function check() {
      const changed={closed:true,message:'This review changed. Check Tracker before continuing.'};
      const entries=readLocal('tracker',[]).filter(row=>row.pack?.jobId===jobId);
      if (entries.length!==1) return setResult(changed);
      const [row]=entries;
      try {
        const pack=validatePack(row.pack);
        if (!pack || pack.company!==company || pack.title!==title || pack.sourceUrl!==url ||
            row.url!==url || row.title!==title || row.company!==company) return setResult(changed);
        if (row.status==='Applied' && pack.confirmation) {
          setResult({closed:true,message:pack.confirmation.kind==='observed'
            ? 'Sent · Tracker received a matching submission receipt.' : 'You recorded confirmation in Tracker.'});
        } else if (row.status==='Submission unverified') {
          setResult({closed:true,message:'Tracker shows submission unverified. Check for a receipt before applying again.'});
        } else if (!outstandingReview(row)) setResult(changed);
        else {
          const last=readTimeline(row.timeline).at(-1);
          const progress=last?.kind==='progress' && progressDetails(last);
          setResult(progress && progress.status===row.status ? {closed:false,message:(progress.code==='failed'?'Failed':'Needs input')+' · '+progress.summary+'. '+progress.nextAction} : null);
        }
      } catch { setResult(changed); }
    }
    function onStorage(event:StorageEvent) {
      if (!event.key || event.key==='careerkit:tracker') check();
    }
    window.addEventListener('storage',onStorage);
    check();
    return ()=>window.removeEventListener('storage',onStorage);
  },[opened,jobId,url,title,company]);
  return result;
}
