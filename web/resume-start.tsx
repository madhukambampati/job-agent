import React, {useEffect, useRef, useState} from 'react';
import {ChevronDown, FileCheck2, FileText, LockKeyhole, Upload} from 'lucide-react';
import type {Version} from './apply';
import {resumeLabel, savedResumeLabel} from '../extension/resume-name.mjs';
import {validateResumeText} from './lib/document-input.mjs';
import {resumeWarning} from './lib/resume-warning.mjs';
import {readLocal, saveLocal} from './lib/local.mjs';
import './resume-start.css';

type Props = {
  versions:Version[];
  base:Version|null;
  onChange:(base:Version|null,versions:Version[])=>void;
};
type Panel = 'change'|'paste'|'save'|null;

export function preferredResume(versions:Version[]):Version|null {
  const id = readLocal('defaultResumeId','');
  const selected = (id && versions.find(item=>item.id===id)) || (versions.length===1 ? versions[0] : null);
  return selected?.text.trim() ? selected : null;
}

export default function ResumeStart({versions,base,onChange}:Props) {
  const [panel,setPanel] = useState<Panel>(null);
  const [paste,setPaste] = useState('');
  const [name,setName] = useState('');
  const [reading,setReading] = useState(false);
  const [error,setError] = useState('');
  const heading = useRef<HTMLDivElement>(null);
  const request = useRef(0);
  const selected = base?.id && versions.find(item=>item.id===base.id && item.text===base.text);
  const preferred = selected && preferredResume(versions)?.id===selected.id;
  const label = selected ? savedResumeLabel(selected,versions) : resumeLabel(base?.name,'Pasted resume');
  const warning = React.useMemo(()=>resumeWarning(base?.text ?? ''),[base?.text]);

  useEffect(()=>{
    // Back/forward restores search filters, but must discard private drafts.
    function restore(event:PageTransitionEvent) {
      if (!event.persisted) return;
      request.current++;
      setReading(false);
      setError('');
      setPanel(null);
      setPaste('');
      setName('');
    }
    window.addEventListener('pageshow',restore);
    return ()=>{
      request.current++;
      window.removeEventListener('pageshow',restore);
    };
  },[]);

  function show(next:Panel) {
    setError('');
    setPanel(next);
    setPaste('');
    setName(next==='save' ? label.slice(0,80) : '');
    if (!next) requestAnimationFrame(()=>heading.current?.focus({preventScroll:true}));
  }
  function useResume(resume:Version|null, updated=versions) {
    show(null);
    onChange(resume,updated);
  }
  async function upload(file?:File) {
    if (!file) return;
    const token = ++request.current;
    setReading(true);
    setError('');
    try {
      // Keep the document tools off the first Jobs page load.
      const {extractResume} = await import('./lib/documents');
      const text = await extractResume(file);
      if (request.current===token) useResume({id:'',name:resumeLabel(file.name).slice(0,80),text});
    } catch (cause) {
      const message=cause instanceof Error ? cause.message : 'Could not read that file.';
      if (request.current===token) setError(/paste/i.test(message) ? message : message+' Try pasting your resume text.');
    } finally {
      if (request.current===token) setReading(false);
    }
  }
  function usePaste() {
    try {
      useResume({id:'',name:'Pasted resume',text:validateResumeText(paste)});
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Check your resume text.');
    }
  }
  function makeDefault() {
    if (!base) return;
    const current:Version[] = readLocal('resumes',[]);
    const existing = current.find(item=>item.id===base.id);
    if (selected && (!existing || existing.text!==base.text || existing.name!==selected.name)) {
      setError('This saved resume changed in another tab. Reload and select it again.'); return;
    }
    if (!selected && current.length>=20) {
      setError('You have 20 saved resumes. Remove one in Apply before saving another.'); return;
    }
    const next = selected || {id:crypto.randomUUID(),name:resumeLabel(name,'My resume').slice(0,80),text:base.text};
    const updated = selected ? current : [next,...current];
    if (!selected && !saveLocal('resumes',updated)) {
      setError('Browser storage is full or unavailable. Your resume is still in this tab.'); return;
    }
    const saved = saveLocal('defaultResumeId',next.id);
    useResume(next,updated);
    if (!saved) setError('Your resume is saved, but the browser could not save the default selection.');
  }

  const inputActions = <>
    <label className="rs-upload" title="PDF, DOCX or TXT up to 5 MB">
      <Upload size={16} aria-hidden="true"/> Upload<span className="rs-long"> resume</span>
      <input type="file" aria-label="Upload resume" aria-describedby="rs-types" accept=".pdf,.docx,.txt"
        disabled={reading} onChange={event=>{void upload(event.target.files?.[0]);event.target.value='';}}/>
    </label>
    <button type="button" aria-label="Paste resume" disabled={reading} onClick={()=>show('paste')}>Paste<span className="rs-long"> resume</span></button>
  </>;
  return <section className="resume-start" aria-label="Resume for job applications" spellCheck={false}>
    <div className="rs-row">
      <span className="rs-symbol" aria-hidden="true">{base ? <FileCheck2 size={21}/> : <FileText size={21}/>}</span>
      <div className="rs-heading" ref={heading} tabIndex={-1} role="status" aria-atomic="true">
        <strong title={base ? label : undefined}>{base ? label : <><span className="rs-long">Prepare applications with your resume</span><span className="rs-short">Your resume</span></>}</strong>
        <div>{reading ? 'Reading on this device…' : selected
          ? preferred ? 'Default in this browser' : 'Saved in this browser'
          : <>{!base && <span className="rs-long">PDF, DOCX or TXT up to 5 MB · </span>}This tab only{!base && <span className="rs-long"> unless you save it</span>}</>}</div>
      </div>
      <span className="rs-accessible" id="rs-types">PDF, DOCX or TXT up to 5 MB. Your resume stays in this tab unless you save it.</span>
      <div className="rs-actions">
        {panel ? <button type="button" disabled={reading} onClick={()=>show(null)}>Cancel</button>
          : !base && !versions.length ? inputActions : <>
            {base && !preferred && <button type="button" className="rs-default" onClick={()=>selected ? makeDefault() : show('save')}>
              {selected ? 'Set as default' : 'Save as default'}</button>}
            <button type="button" aria-label={base ? 'Change resume' : 'Choose resume'} onClick={()=>show('change')}>
              {base ? 'Change' : 'Choose'}<span className="rs-long"> resume</span> <ChevronDown size={15} aria-hidden="true"/>
            </button>
          </>}
      </div>
    </div>
    {warning && <p role="status" className="notice">{warning}</p>}
    {panel==='change' && <div className="rs-panel">
      {!!versions.length && <label>Saved resume
        <select autoFocus disabled={reading} value={selected ? selected.id : ''} onChange={event=>{
          const item=versions.find(item=>item.id===event.target.value);
          if (item) useResume(item);
        }}>
          <option value="" disabled>Choose a saved resume</option>
          {versions.map(item=><option key={item.id} value={item.id}>{savedResumeLabel(item,versions)}</option>)}
        </select>
      </label>}
      <div className="rs-actions">{inputActions}
        {base && <button type="button" disabled={reading} onClick={()=>useResume(null)}>Clear selection</button>}
      </div>
      <p>PDF, DOCX or TXT up to 5 MB.{!!versions.length && <> Edit or remove saved versions in <a href="/apply/#single">Apply → My resume</a>.</>}</p>
    </div>}
    {panel==='paste' && <div className="rs-panel">
      <label>Paste resume text
        <textarea autoFocus rows={5} autoComplete="off" value={paste} onChange={event=>{
          if (event.target.value.length>100_000) {
            setError('This text would exceed 100,000 characters. Shorten the resume and try again.');return;
          }
          setError('');setPaste(event.target.value);
        }}/>
      </label>
      <button className="primary" type="button" disabled={!paste.trim()} onClick={usePaste}>Use this resume</button>
    </div>}
    {panel==='save' && <div className="rs-panel">
      <label>Resume name<input autoFocus maxLength={80} autoComplete="off" value={name} onChange={event=>setName(event.target.value)}/></label>
      <p><LockKeyhole size={14} aria-hidden="true"/> Save the text in this browser for future applications. Anyone using this browser profile can read it.</p>
      <button className="primary" type="button" disabled={!name.trim()} onClick={makeDefault}>Save and set default</button>
    </div>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
