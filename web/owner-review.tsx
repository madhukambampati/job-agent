import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {X} from 'lucide-react';
import {call,cloudTarget,oneTapKey,readSetup,readResume,reusable,resumeFile} from './lib/one-tap.mjs';
import {documentBinding} from './lib/reviewed-send.mjs';
import {readLocal,saveLocal} from './lib/local.mjs';
import {getFeedFile} from './lib/public-feed';
import {extractResume} from './lib/documents';
import {ClaimCheck} from './review';
import {prepareApplication,prepareRoleDraft,letterDate,exportApplicationDocx} from './lib/application.mjs';
import {scoreResume} from './lib/scoring.mjs';
import {savedAnswers} from './answer-bank';
import {TailoringChoice,type Tailoring} from './tailoring-choice';

async function docx(text:string,kind:'resume'|'letter') {
  const blob=await exportApplicationDocx(text,kind);
  return resumeFile(new File([blob],kind==='resume'?'Resume.docx':'Cover-Letter.docx'));
}

const plain=(text:unknown)=>String(text??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const sameTitle=(a:unknown,b:unknown)=>!!plain(a) && plain(a)===plain(b);

// This path is mounted only for an authenticated owner who explicitly chose
// review. Parse the actual approved file, even if Jobs is scoring a different CV.
async function load(job,signal:AbortSignal) {
  const setup=readSetup(),file=readResume(),device=oneTapKey(),key=cloudTarget(job.applyUrl)?.key;
  if(!device || !file || !setup.approved || !key) throw new Error('Confirm your resume in Profile first.');
  const binding=await documentBinding(device,setup,file,key);
  const source=await extractResume(new File([Uint8Array.from(atob(file.bytes),c=>c.charCodeAt(0))],file.name,{type:file.type}));
  let posting=job.description || '';
  if(!posting && job.detailPath) {
    const rows=await getFeedFile(job.detailPath,signal);
    const row=rows.find(item=>item.id===job.id && item.applyUrl===job.applyUrl && item.company===job.company && item.title===job.title);
    if(!row) throw new Error('This posting changed. Reopen the job to review it.');
    posting=row.description || '';
  }
  // Company lists and direct links carry only a title. Read this one public
  // posting. Without it, the owner can still paste the text or continue.
  if(!posting) {
    const found=await call('POST','posting',{url:job.applyUrl},signal).then(reply=>reply.posting,()=>null);
    if(typeof found?.description==='string' && sameTitle(found.title,job.title)) posting=found.description;
  }
  const extras=setup.binding ? savedAnswers().answers.map(({question,value})=>({question,answer:value}))
    .filter(entry=>reusable(entry)&&!setup.answers.some(a=>a.question.trim().toLowerCase()===entry.question.trim().toLowerCase())) : [];
  return {setup,file,binding,source,posting,extras};
}

export default function OwnerReview({job,send,close,again}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [data,setData]=useState<Awaited<ReturnType<typeof load>>>();
  const [error,setError]=useState('');
  const [mode,setMode]=useState<Tailoring>(job.metadataOnly?'off':'honest');
  const [description,setDescription]=useState('');
  const [input,setInput]=useState('');
  const [letter,setLetter]=useState<string>();
  const [cover,setCover]=useState(false);
  const [include,setInclude]=useState(false);
  const [showForm,setShowForm]=useState(()=>readLocal('oneTapShowForm',true)!==false);
  const [busy,setBusy]=useState(false);
  const [approved,setApproved]=useState(false);
  useEffect(()=>{
    const root=dialog.current!,ctl=new AbortController();
    root.showModal();
    load(job,ctl.signal).then(value=>{
      if(ctl.signal.aborted) return;
      setData(value);setInput(value.posting);setDescription(value.posting);
      if(value.posting) setMode('honest');
    }).catch(reason=>{if(!ctl.signal.aborted)setError(reason.message);});
    return ()=>{ctl.abort();root.close();};
  },[]);
  const result=React.useMemo(()=>{
    if(!data) return {};
    try {
      const source={resume:data.source,title:job.title,company:job.company,tailoring:mode,letterDate:letterDate(),links:data.setup.person,
        name:[data.setup.person.givenName,data.setup.person.familyName].join(' ')};
      const draft=description.trim() ? prepareApplication({...source,description}) : prepareRoleDraft(source);
      return {draft,score:description.trim()?scoreResume(data.source,description,job.title).score:null};
    } catch(reason) {return {error:reason.message};}
  },[data,description,mode]);
  const {draft,score}=result;
  const text=letter??draft?.letterText??'';
  const pending=description!==input;
  function regenerate(next:Tailoring) {
    if(letter!==undefined && !window.confirm('Replace your edited letter with a new draft?')) return;
    setMode(next);setDescription(input);setLetter(undefined);setApproved(false);setError('');
  }
  async function deliver(event:React.MouseEvent<HTMLButtonElement>) {
    if(!event.isTrusted || !navigator.userActivation?.isActive || window.top!==window.self ||
      !approved || !data || !draft || busy || pending) return;
    setBusy(true);setError('');
    try {
      const resume=mode==='off'?data.file:await docx(draft.resumeText,'resume');
      const extra=cover?{cover:await docx(text,'letter'),coverText:text}:{};
      if(!dialog.current?.open || document.visibilityState!=='visible') {
        setError('Return to this review to approve sending.');return;
      }
      await send({binding:data.binding,resume,...extra,answers:include?data.extras:[],known:data.setup.answers,showForm});
    } catch(reason) {setError(reason.message);}
    finally {setBusy(false);}
  }
  return createPortal(<dialog className="apply-sheet owner-review" ref={dialog} spellCheck={false} aria-labelledby="review-job"
    onCancel={event=>{event.preventDefault();if(!busy)close();}}>
    <header className="sheet-head"><div><span className="eyebrow">Check before sending</span>
      <h2 id="review-job">{job.title}</h2><strong>{job.company}</strong></div>
      <button className="icon" disabled={busy} aria-label="Close review" onClick={close}><X size={18}/></button></header>
    {!data&&!error&&<p role="status">Reading your approved resume and preparing documents on this device…</p>}
    {data&&<>
      {again&&<p role="alert">You already applied for this title at this company. Check the posting before choosing Apply anyway.</p>}
      <p>Using {data.file.name} · {data.setup.person.email}</p>
      <p>Destination · <strong>{cloudTarget(job.applyUrl)?.provider==='ashby'?'Ashby':'Greenhouse'}</strong> · {new URL(job.applyUrl).host}</p>
      <TailoringChoice mode={mode} change={regenerate} disabled={busy}/>
      {!description.trim()&&<p className="notice">Only the job title is available. This draft uses your resume and the title. No match score is available.</p>}
      <details><summary>{description.trim()?'Check job description':'Add job description for a closer match'}</summary>
        <label>Job description<textarea maxLength={100000} rows={5} value={input} disabled={busy} onChange={event=>{setInput(event.target.value);setApproved(false);}}/></label>
        <button disabled={!pending||busy} onClick={()=>regenerate(mode)}>Update drafts</button>
      </details>
      {score!=null&&<strong>Estimated resume match · {score}%</strong>}
      {draft&&<>
        <details open><summary>Resume · {mode==='off'?'Original file':'Single-column DOCX'}</summary>
          <pre tabIndex={0}>{draft.resumeText}</pre></details>
        {mode!=='off'&&<ClaimCheck resume={data.source} text={draft.resumeText} allow={[job.title,job.company,data.setup.person.givenName+' '+data.setup.person.familyName]}/>}
        {mode==='off'&&<small>Extracted text preview. The original file will be attached.</small>}
        {!!draft.changeEvidence.length&&<details><summary>Sources for these changes</summary>
          <ul>{draft.changeEvidence.map((entry,i)=><li key={i}>{entry.change} Line {entry.line} · {entry.evidence}</li>)}</ul></details>}
        <details><summary>Cover letter preview · {cover?'Included':'Optional'}</summary><pre tabIndex={0}>{text}</pre></details>
        <label className="check"><input disabled={busy} type="checkbox" checked={cover}
          onChange={event=>{setCover(event.target.checked);setApproved(false);}}/>Include cover letter</label>
        {cover&&<><ClaimCheck resume={data.source} text={text} allow={[job.title,job.company,letterDate(),...Object.values(data.setup.person) as string[]]}/><label>Cover letter<textarea rows={8} maxLength={12000} disabled={busy} value={text}
          onChange={event=>{setLetter(event.target.value);setApproved(false);}}/></label>
          <small>If the form cannot accept this letter, the application stops before submission.</small></>}
        <details><summary>Profile and approved answers</summary>
          <dl>{Object.entries({...data.setup.person,...data.setup.facts}).map(([key,value])=>
            <div key={key}><dt>{key}</dt><dd>{String(value)}</dd></div>)}
          {data.setup.answers.map(({question,answer},i)=><div key={i}><dt>{question}</dt><dd>{String(answer)}</dd></div>)}</dl></details>
        {!!data.extras.length&&<><ul>{data.extras.map(entry=><li key={entry.question}>{entry.question} · {entry.answer}</li>)}</ul>
          <label className="check"><input type="checkbox" disabled={busy} checked={include}
            onChange={event=>{setInclude(event.target.checked);setApproved(false);}}/>Include these additional answer bank entries for this job</label></>}
        <label className="check"><input type="checkbox" disabled={busy} checked={showForm}
          onChange={event=>{setShowForm(event.target.checked);saveLocal('oneTapShowForm',event.target.checked);}}/>Show me the completed form before it is submitted</label>
        <p>{showForm?'The private service fills the form at '+job.company+' with these files, your profile and answers, then waits up to 24 hours for your approval. The employer’s form receives the files while it is filled. Missing answers wait for you too, on any of your devices.'
          :'The private service will fill and submit to '+job.company+' using these files, profile and answers. Missing answers pause submission. Keep this tab open to answer them with the same files for up to one hour.'} Login and human checks require the employer site.</p>
        <label className="check"><input type="checkbox" disabled={busy||pending} checked={approved}
          onChange={event=>setApproved(event.target.checked)}/>I reviewed these details and documents for this job.</label>
      </>}
    </>}
    {(result.error||error)&&<p role="alert">{result.error||error}</p>}
    {pending&&<p role="status">Update drafts to use the edited description.</p>}
    <div className="apply-dock"><button className="primary" onClick={deliver} disabled={!draft||busy||!approved||pending||cover&&!text.trim()}>
      {busy?'Preparing to send…':again?'Apply anyway':showForm?'Approve and fill the form':'Approve and send'}</button></div>
  </dialog>,document.body);
}
