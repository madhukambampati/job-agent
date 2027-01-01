import React, {useEffect, useMemo, useRef, useState} from 'react';
import {ArrowLeft,ArrowRight,ArrowUp,ArrowDown,BriefcaseBusiness,Copy,Download,FileText,LockKeyhole,Mail} from 'lucide-react';
import type {Version} from './apply';
import ResumeStart,{preferredResume,useSharedDefault} from './resume-start';
import {DocumentReview,MatchSummary,useAccuracyCheck,type Template} from './review';
import {savedResumeLabel} from '../extension/resume-name.mjs';
import {download,readLocal} from './lib/local.mjs';
import {renderApplicationDocx,renderApplicationPdf} from './lib/document-layout.mjs';
import {splitResume,reorderResume} from './lib/resume-editor.mjs';
import {scoreResume} from './lib/scoring.mjs';
import {letterDate} from './lib/application.mjs';
import {studioDraft,studioFilename,reviewClaims} from './lib/studio.mjs';
import './studio.css';

type Job={title:string,company:string,description:string};
type Result=ReturnType<typeof studioDraft>;
const wordCount=(text:string)=>text.trim() ? text.trim().split(/\s+/).length : 0;
const message=(cause:unknown)=>cause instanceof Error ? cause.message : 'Unable to prepare this document. Check the text and try again.';

export default function Studio({letters}:{letters:boolean}) {
  const [versions,setVersions]=useState<Version[]>(()=>readLocal('resumes',[]));
  const [base,setBase]=useState<Version|null>(()=>preferredResume(versions));
  const [saved]=useState<Job[]>(()=>readLocal('saved',[]).filter((j:Job)=>j.description?.trim() && j.title.length<=240 && j.company.length<=240 && j.description.length<=100000).slice(0,100));
  const [job,setJob]=useState<Job>({title:'',company:'',description:''});
  const [name,setName]=useState('');
  const [tone,setTone]=useState('standard');
  const [length,setLength]=useState('standard');
  const [result,setResult]=useState<Result|null>(null);
  useSharedDefault(base,versions,setBase,setVersions,!!result);
  const [error,setError]=useState('');
  const heading=useRef<HTMLHeadingElement>(null);
  const source=base?.text ?? '';
  const resumeName=base?.id ? savedResumeLabel(base,versions) : base?.name || 'Entered text';
  const tailored=!!job.description.trim();

  useEffect(()=>{
    function restore(e:PageTransitionEvent) {
      if (!e.persisted) return;
      const list=readLocal('resumes',[]);
      setVersions(list); setBase(preferredResume(list));
      setResult(null);setJob({title:'',company:'',description:''});setName('');setError('');
    }
    window.addEventListener('pageshow',restore);
    return ()=>window.removeEventListener('pageshow',restore);
  },[]);
  function prepare() {
    setError('');
    try {
      setResult(studioDraft({...job,resume:source,name,tone,length},letters));
      requestAnimationFrame(()=>heading.current?.focus());
    } catch (cause) { setError(message(cause)); }
  }
  function field(key:keyof Job,value:string) {setJob({...job,[key]:value});setError('');}
  return <div className="studio wrap" spellCheck={false}>
    <header className="studio-head">
      <div>
        <h1 tabIndex={-1} ref={heading}>{letters?<>Cover Letters</>:<>Resume Studio</>}</h1>
        <p>{result ? [result.title,result.company].filter(Boolean).join(' · ') || 'Review your document'
          : letters ? 'Write a letter using examples from your resume and the employer’s requirements.'
            : 'Format your resume or tailor it to a job. Check each change against your original.'}</p>
      </div>
      <span><LockKeyhole size={15}/> On this device</span>
    </header>
    {result ? <Review letters={letters} result={result} resumeName={resumeName} edit={()=>{
      setResult(null);requestAnimationFrame(()=>heading.current?.focus());
    }}/> : <>
      <ResumeStart shared={!letters} versions={versions} base={base} onChange={(next,list)=>{
        setVersions(list);setBase(next);setError('');
      }}/>
      <div className="studio-inputs">
        <section className="studio-card">
          <div className="studio-row">
            <h2><FileText size={19}/> Your resume</h2>
            <small>{wordCount(source)} words</small>
          </div>
          <label htmlFor="studio-resume">Resume text</label>
          <textarea id="studio-resume" rows={16} maxLength={100000} autoComplete="off"
            placeholder="Start with your name and contact details, then add your summary, experience, skills and education."
            value={source} onChange={event=>{
              setError('');
              setBase(event.target.value ? {id:'',name:'Edited resume',text:event.target.value} : null);
            }}/>
          <p className="studio-hint">Check imported text for missing lines. Edits here leave saved copies unchanged.</p>
        </section>
        <section className="studio-card">
          <h2><BriefcaseBusiness size={19}/> Job details</h2>
          {saved.length>0 && <label>Use a saved job<select value="" onChange={e=>{
            const row=saved[Number(e.target.value)];
            if (row) {setJob({title:row.title,company:row.company,description:row.description});setError('');}
          }}><option disabled value="">Choose a listing</option>{saved.map((row,i)=>
            <option key={i} value={i}>{row.title} · {row.company}</option>)}</select></label>}
          <div className="studio-pair">
            <label>Job title<input value={job.title} maxLength={240} autoComplete="off" onChange={e=>field('title',e.target.value)}/></label>
            <label>Company<input value={job.company} maxLength={240} autoComplete="off" onChange={e=>field('company',e.target.value)}/></label>
          </div>
          <label>Job description
            <textarea rows={letters?5:8} maxLength={100000} value={job.description} autoComplete="off"
              placeholder="Paste the responsibilities, requirements and preferred skills." onChange={e=>field('description',e.target.value)}/>
          </label>
          {letters ? <>
            <label>Signature <small>Optional if your name is in the resume</small>
              <input value={name} maxLength={80} autoComplete="off" onChange={e=>{setName(e.target.value);setError('');}}/>
            </label>
            <div className="studio-pair">
              <label>Tone<select value={tone} onChange={e=>setTone(e.target.value)}>
                <option value="standard">Professional</option><option value="warm">Warm</option><option value="formal">Formal</option>
              </select></label>
              <label>Length<select value={length} onChange={e=>setLength(e.target.value)}>
                <option value="standard">Standard</option><option value="brief">Brief</option>
              </select></label>
            </div>
          </> : <p className="studio-hint">Leave these fields blank to format your resume without tailoring. Add a description for a match estimate.</p>}
          {error && <p role="alert">{error}</p>}
          <button type="button" className="primary studio-go" onClick={prepare}>
            {letters?'Draft cover letter':tailored?'Tailor resume':'Format resume'} <ArrowRight size={18}/>
          </button>
        </section>
      </div>
    </>}
  </div>;
}

function Review({letters,result,resumeName,edit}:{letters:boolean,result:Result,resumeName:string,edit:()=>void}) {
  const {draft,original,title,description,name}=result;
  const kind=letters?'letter':'resume';
  const generated=letters ? draft.letterText : draft.resumeText;
  const [text,setText]=useState(generated);
  const [template,setTemplate]=useState<Template>('classic');
  const accuracy=useAccuracyCheck(template);
  const {approved}=accuracy;
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState('');
  const [error,setError]=useState('');
  const [report,setReport]=useState(()=>letters || !result.report ? result.report : scoreResume(generated,description,title));
  const current=React.useDeferredValue(text);
  const warnings=useMemo(()=>reviewClaims(original,generated,current),[original,generated,current]);
  const canSave=approved && !!text.trim() && !busy && text===current;
  const edited=generated!==text;
  const revision={...draft,...(letters ? {letterText:text}:{resumeText:text})};
  function change(value:string) {
    setText(value);accuracy.revoke();setStatus('');setError('');
    if (!letters) setReport(null);
  }
  async function save(format:'pdf'|'docx') {
    if (!canSave) return;
    setBusy(true);setStatus('Preparing your file…');setError('');
    try {
      const render=format==='pdf'?renderApplicationPdf:renderApplicationDocx;
      const blob=await render(text,kind,template);
      const filename=studioFilename(name,title,letters,format);
      download(filename,blob,blob.type);
      setStatus('Download requested · '+filename);
    } catch (cause) {setStatus('');setError(message(cause));}
    finally {setBusy(false);}
  }
  async function copy() {
    try {await navigator.clipboard.writeText(text);setStatus('Copied. Clear the clipboard when finished.');setError('');}
    catch {setError('Select the draft text and copy manually.');}
  }

  return <>
    <div className="studio-row studio-navigation">
      <button className="studio-back" disabled={busy} onClick={()=>{
        if(!edited || confirm('Discard your edits to this draft and return to the original inputs?')) edit();
      }}><ArrowLeft size={16}/> Edit inputs</button>
      {result.report && <a href="#studio-match">{letters?'Source resume':'Resume'} match · {report?.score!=null
        ? report.score+'% estimate' : report?'Check evidence':'Update estimate'} <ArrowDown size={15}/></a>}
    </div>
    <div className="studio-review">
      <section className="studio-card">
        <DocumentReview allow={[title,result.company,name,letterDate()]} original={original} name={resumeName} draft={revision} edited={edited}
          generatedResume={draft.resumeText} onUseResume={busy || letters ? undefined : change}
          focus={kind} template={template} reconfirm={accuracy.reconfirm} onTemplate={value=>{
            if (!busy && value!==template) {setTemplate(value);accuracy.revoke('template');setStatus('');setError('');}
          }}/>
      </section>
      <section className="studio-card">
        <div className="studio-row"><h2>{letters?<Mail size={19}/>:<FileText size={19}/>} Edit draft</h2>
          <small>{wordCount(text)} words</small></div>
        <label htmlFor="studio-editor">{letters?'Cover letter':'Resume draft'}</label>
        <textarea id="studio-editor" autoComplete="off" maxLength={letters?12000:100000} rows={15}
          value={text} readOnly={busy} onChange={e=>change(e.target.value)}/>
        {!letters && <Sections text={text} disabled={busy} change={change}/>}
        {edited && <button disabled={busy} className="studio-back" onClick={()=>{
          if(confirm('Discard your edits and restore the generated draft?'))change(generated);
        }}>Restore draft</button>}
        {!!warnings.length && <p className="studio-warning" role="status">
          <strong>Check these additions against your source</strong> · {warnings.join(', ')}. Only keep claims you can support.
        </p>}
        <p className="studio-hint">Check names, dates, skills and figures. The local checks can miss unsupported claims.</p>
        {accuracy.reminder}
        <label className="check">
          <input {...accuracy.inputProps} type="checkbox" disabled={!text.trim()||busy||current!==text} checked={approved}
            onChange={e=>e.target.checked ? accuracy.confirm() : accuracy.revoke()}/>
          I reviewed the draft and confirm it is accurate.
        </label>
        <div className="studio-actions">
          <button className="primary" disabled={!canSave} onClick={()=>save('pdf')}><Download size={16}/> Download PDF</button>
          <button disabled={!canSave} onClick={()=>save('docx')}><Download size={16}/> DOCX</button>
          <button disabled={!canSave} onClick={copy}><Copy size={16}/> Copy</button>
        </div>
        {status && <p role="status">{status}</p>}{error && <p role="alert">{error}</p>}
      </section>
    </div>
    {result.report && <section className="studio-card studio-match" id="studio-match" tabIndex={-1}>
      <div className="studio-row">
        <h2>{letters?'Source resume match':'Resume match'}</h2>
        {!letters && <small>Original estimate · {result.report.score===null?'Unscored':result.report.score+'%'}</small>}
      </div>
      <MatchSummary report={report} excerpt={false}/>
      {!report && <button onClick={()=>setReport(scoreResume(text,description,title))} disabled={!text.trim()}>Recalculate match</button>}
    </section>}
  </>;
}

function Sections({text,disabled,change}:{text:string,disabled:boolean,change:(value:string)=>void}) {
  const sections=useMemo(()=>splitResume(text).slice(1),[text]);
  if (sections.length<2 || sections.length>40) return null;
  return <details>
    <summary>Reorder sections</summary>
    {sections.map(({heading},i)=><div className="studio-section" key={i}><span>{heading}</span>
      <button disabled={disabled||!i} aria-label={'Move '+heading+' up'} onClick={()=>change(reorderResume(text,i+1,-1))}><ArrowUp size={15}/></button>
      <button disabled={disabled||i===sections.length-1} aria-label={'Move '+heading+' down'} onClick={()=>change(reorderResume(text,i+1,1))}><ArrowDown size={15}/></button>
    </div>)}
  </details>;
}
