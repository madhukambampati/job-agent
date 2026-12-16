import React, {useEffect, useRef, useState} from 'react';
import {ChevronDown, FileCheck2, FileText, LockKeyhole, Upload} from 'lucide-react';
import type {Version} from './apply';
import {resumeLabel, savedResumeLabel} from '../extension/resume-name.mjs';
import {validateResumeText} from './lib/document-input.mjs';
import {resumeWarning} from './lib/resume-warning.mjs';
import {activeProfileId, preferredResume, saveDefaultResume} from './lib/resume-choice.mjs';
export {preferredResume};
import './resume-start.css';

type Props = {
  versions:Version[];
  base:Version|null;
  onChange:(base:Version|null,versions:Version[])=>void;
};
type Panel = 'change'|'paste'|'save'|null;

type Change = (version:Version,versions:Version[])=>void;
function Updated({item}:{item:Version}) {
  const stamp=item.updatedAt;
  return typeof stamp==='number' && Number.isSafeInteger(stamp) && stamp>0 && stamp<=8.64e15 ?
    <time dateTime={new Date(stamp).toISOString()}> · Updated {new Date(stamp).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})}</time>
    : null;
}

function DefaultPanel({initialName,confirm,cancel,disabled=false,inline=false}:{
  initialName:string,confirm:(name:string)=>void,cancel?:()=>void,disabled?:boolean,inline?:boolean
}) {
  const [name,setName]=useState(initialName.slice(0,80));
  return <div className="rs-panel">
    <label>{inline?'Default resume name':'Resume name'}<input autoFocus maxLength={80} autoComplete="off" value={name}
      disabled={disabled} onChange={event=>setName(event.target.value)} onKeyDown={event=>{
        if (event.key==='Enter') {
          event.preventDefault();
          if (name.trim() && !disabled) confirm(name);
        }
      }}/></label>
    <p><LockKeyhole size={14} aria-hidden="true"/> Use this resume in Jobs, Apply and Autopilot. Anyone using this browser profile can read the saved text.</p>
    <div className="rs-actions">
      <button className="primary" type="button" disabled={disabled || !name.trim()} onClick={()=>confirm(name)}>Save and set default</button>
      {cancel && <button type="button" disabled={disabled} onClick={cancel}>Cancel</button>}
    </div>
  </div>;
}

function useDefault(versions:Version[],onSaved:Change) {
  const [profile]=useState(activeProfileId);
  const [failure,setFailure]=useState('');
  function save(base:Version,name:string) {
    try {
      const {next,resumes}=saveDefaultResume(base,name,versions,profile);
      setFailure('');
      onSaved(next,resumes);
    } catch (error) {
      setFailure(error instanceof Error && !(error instanceof DOMException) ? error.message :
        'Browser storage is unavailable. Your resume has not been saved.');
    }
  }
  return {save,failure,reset:()=>setFailure('')};
}

// Embedded in editable resume forms and in draft review. Only the original
// master is eligible for saving, never a job-specific revision or an answer.
export function ResumeSave({base,versions,onSaved,disabled=false}:{
  base:Version,versions:Version[],onSaved:Change,disabled?:boolean
}) {
  const [open,setOpen]=useState(false);
  const {save,failure,reset}=useDefault(versions,(item,items)=>{setOpen(false);onSaved(item,items);});
  useEffect(()=>{setOpen(false);reset();},[base.text,base.id,base.name]);
  if (!base.text.trim()) return null;
  const selected=versions.find(item=>item.id===base.id && item.text===base.text);
  const preferred=selected && preferredResume(versions)?.id===selected.id;
  const name=selected ? savedResumeLabel(selected,versions) : resumeLabel(base.name,'Pasted resume');
  return <div className="rs-inline">
    <div className="rs-summary">
      <div role="status"><strong>{name}</strong><br/>{selected
        ? <><span>{preferred?'Default in this browser':'Saved in this browser'}</span><Updated item={selected}/></>
        : 'Temporary · Save to reuse across pages'}</div>
      {!preferred && !open && <button type="button" disabled={disabled} onClick={()=>selected ? save(base,name) : setOpen(true)}>
        {selected?'Set as default':'Save as default'}</button>}
    </div>
    {open && <DefaultPanel inline initialName={name} disabled={disabled} confirm={label=>save({...base,id:''},label)} cancel={()=>{setOpen(false);reset();}}/>}
    {failure && <p role="alert">{failure}</p>}
  </div>;
}

function useFileDrop(disabled:boolean,onFile:(file:File)=>void) {
  const [drag,setDrag]=useState(false);
  const [dropError,setDropError]=useState('');
  const handlers={
    onDragOver(event:React.DragEvent) {
      if (!event.dataTransfer.types.includes('Files')) return;
      event.preventDefault();
      event.dataTransfer.dropEffect=disabled?'none':'copy';
      if (!disabled) setDrag(true);
    },
    onDragLeave(event:React.DragEvent) {
      if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDrag(false);
    },
    onDrop(event:React.DragEvent) {
      if (!event.dataTransfer.types.includes('Files')) return;
      event.preventDefault();
      setDrag(false);
      if (disabled) return;
      if (event.dataTransfer.files.length!==1) return setDropError('Drop one PDF, DOCX or TXT resume at a time.');
      setDropError('');
      onFile(event.dataTransfer.files[0]);
    }
  };
  return {drag,handlers,dropError,clearDrop:()=>setDropError('')};
}

export function ResumeDrop({label,disabled=false,onFile}:{
  label:string,disabled?:boolean,onFile:(file:File)=>void
}) {
  const {drag,handlers,dropError,clearDrop}=useFileDrop(disabled,onFile);
  return <>
    <label className={'rs-drop'+(drag?' rs-over':'')} {...handlers}>
      <Upload size={18} aria-hidden="true"/>
      <span><strong>{label}</strong><small>Choose or drop one file · Up to 5 MB</small></span>
      <input type="file" aria-label={label} accept=".pdf,.docx,.txt" disabled={disabled}
        onChange={event=>{const file=event.target.files?.[0]; event.target.value=''; if (file) {clearDrop();onFile(file);}}}/>
    </label>
    {dropError && <p role="alert">{dropError}</p>}
  </>;
}

export default function ResumeStart({versions,base,onChange}:Props) {
  const [panel,setPanel] = useState<Panel>(null);
  const [paste,setPaste] = useState('');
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
    reset();clearDrop();
    if (!next) requestAnimationFrame(()=>heading.current?.focus({preventScroll:true}));
  }
  function chooseResume(resume:Version|null, updated=versions) {
    show(null);
    onChange(resume,updated);
  }
  async function upload(file?:File) {
    if (!file) return;
    const token = ++request.current;
    setReading(true);
    setError('');clearDrop();
    try {
      // Keep the document tools off the first Jobs page load.
      const {extractResume} = await import('./lib/documents');
      const text = await extractResume(file);
      if (request.current===token) chooseResume({id:'',name:resumeLabel(file.name).slice(0,80),text});
    } catch (cause) {
      const message=cause instanceof Error ? cause.message : 'Could not read that file.';
      if (request.current===token) setError(/paste/i.test(message) ? message : message+' Try pasting your resume text.');
    } finally {
      if (request.current===token) setReading(false);
    }
  }
  function usePaste() {
    try {
      chooseResume({id:'',name:'Pasted resume',text:validateResumeText(paste)});
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Check your resume text.');
    }
  }
  const {save,failure,reset}=useDefault(versions,chooseResume);
  const {drag,handlers,dropError,clearDrop}=useFileDrop(reading || !!panel && panel!=='change',upload);

  const inputActions = <>
    <label className="rs-upload" title="PDF, DOCX or TXT up to 5 MB">
      <Upload size={16} aria-hidden="true"/> Upload<span className="rs-long"> resume</span>
      <input type="file" aria-label="Upload resume" aria-describedby="rs-types" accept=".pdf,.docx,.txt"
        disabled={reading} onChange={event=>{void upload(event.target.files?.[0]);event.target.value='';}}/>
    </label>
    <button type="button" aria-label="Paste resume" disabled={reading} onClick={()=>show('paste')}>Paste<span className="rs-long"> resume</span></button>
  </>;
  return <section className={'resume-start'+(drag ? ' rs-over':'')} {...handlers} aria-label="Resume for job applications" spellCheck={false}>
    <div className="rs-row">
      <span className="rs-symbol" aria-hidden="true">{base ? <FileCheck2 size={21}/> : <FileText size={21}/>}</span>
      <div className="rs-heading" ref={heading} tabIndex={-1} role="status" aria-atomic="true">
        <strong title={base ? label : undefined}>{base ? label : <><span className="rs-long">Prepare applications with your resume</span><span className="rs-short">Your resume</span></>}</strong>
        <div>{reading ? 'Reading on this device…' : selected
          ? <><span>{preferred ? 'Default in this browser' : 'Saved in this browser'}</span><Updated item={selected}/></>
          : <>{!base && <span className="rs-long">Drop a PDF, DOCX or TXT up to 5 MB · </span>}This tab only{!base && <span className="rs-long"> unless you save it</span>}</>}</div>
      </div>
      <span className="rs-accessible" id="rs-types">PDF, DOCX or TXT up to 5 MB. Your resume stays in this tab unless you save it.</span>
      <div className="rs-actions">
        {panel ? <button type="button" disabled={reading} onClick={()=>show(null)}>Cancel</button>
          : !base && !versions.length ? inputActions : <>
            {base && !preferred && <button type="button" className="rs-default" onClick={()=>selected ? save(selected,label) : show('save')}>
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
          if (item) chooseResume(item);
        }}>
          <option value="" disabled>Choose a saved resume</option>
          {versions.map(item=><option key={item.id} value={item.id}>{savedResumeLabel(item,versions)}</option>)}
        </select>
      </label>}
      <div className="rs-actions">{inputActions}
        {base && <button type="button" disabled={reading} onClick={()=>chooseResume(null)}>Clear selection</button>}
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
    {panel==='save' && base && <DefaultPanel initialName={label} confirm={name=>save({...base,id:''},name)}/>}
    {(dropError || error || failure) && <p role="alert">{dropError || error || failure}</p>}
  </section>;
}
