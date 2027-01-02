import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, Bookmark, BriefcaseBusiness, ChevronDown, Clock3, Download, FileText, Puzzle, Zap } from 'lucide-react';
import {confirmSharedUpload,preferredResume,ResumeDrop,ResumeSave,useSharedDefault} from './resume-start';
import {validateResumeText} from './lib/document-input.mjs';
import {AnswerBank} from './answer-bank';
import {ExtensionIntegrity} from './extension-integrity';
import type { ApplicationJob, Version } from './apply';
import WorkspaceRoute from './route-loading';
import { resumeWarning } from './lib/resume-warning.mjs';
import { resumeLabel, savedResumeLabel } from '../extension/resume-name.mjs';
import {countries, isExpired, roleOptions, safeHttps} from './lib/jobs.mjs';
import {readJobPreferences,workModes} from './lib/job-preferences.mjs';
import {employmentLabel} from './lib/employment.mjs';
import { readLocal } from './lib/local.mjs';
import { activeProfileId } from './lib/resume-choice.mjs';
import { activeProfile,readProfiles,saveActiveResumes } from './lib/profiles.mjs';
import {oneTapKey,pruneProfileSetup,watchDevice} from './lib/one-tap.mjs';
import {JobAction} from './one-tap-button';
import { applicationUrlLimit, isTracked } from './lib/track-job.mjs';
import {findPublication} from './lib/lever-publication';
import {leverDirectory} from './lib/lever-route.mjs';
import {singleTarget} from './lib/single-delivery.mjs';
import {contactEndpoint} from './lib/posting-contact.mjs';
import './apply-page.css';
import { readSession } from './lib/auto-session';

const AutoApply = React.lazy(() => import('./auto-apply'));
const Apply = React.lazy(() => import('./apply'));

type Listing = ApplicationJob & { id:string };
type ResumeProps = {
  versions:Version[], setVersions:(next:Version[]) => void,
  base:Version | null, setBase:(next:Version | null) => void
};

function MyResume({ versions, setVersions, base, setBase }:ResumeProps) {
  const [profile]=useState(activeProfileId);
  const [fileError,setFileError]=useState('');
  const fileRequest=React.useRef(0);
  useEffect(()=>()=>{fileRequest.current++;},[]);
  const [reading, setReading] = useState(false);
  const [message, setMessage] = useState('');
  const version = base ?? { id:'', name:'', text:'' };
  const warning = React.useMemo(()=>resumeWarning(version.text),[version.text]);
  const selected = versions.find(item => item.id === version.id);
  const displayName = selected && selected.name === version.name ? savedResumeLabel(selected,versions) : version.name;
  function change(next:Version | null) {
    setFileError(''); setBase(next);
    setMessage('');
  }
  async function importFile(file?:File) {
    if (!file) return;
    const token=++fileRequest.current;
    setFileError(''); setReading(true);
    setMessage('Reading your file…');
    try {
      const {extractResume} = await import('./lib/documents').catch(()=>{
        throw new Error('The resume reader could not load.');
      });
      if (token!==fileRequest.current) return;
      const text = await extractResume(file);
      if (token!==fileRequest.current) return;
      const name = resumeLabel(file.name, '').slice(0,80);
      const imported={ id:'', name:name || 'Imported resume', text };
      const saved=confirmSharedUpload(imported,versions,profile);
      if (saved) {
        setVersions(saved.resumes);change(saved.next);
        setMessage('Profile default saved. Jobs, Apply and Resume Studio will use this resume.');
        return;
      }
      change(imported);
      setMessage(name ? 'Review the extracted text before saving.' : 'The file has a generated name. Choose a resume name you’ll recognize and review the text before saving.');
    } catch (error) {
      setMessage(''); setFileError((error instanceof Error ? error.message : 'This file could not be read.')+' No changes made. Try pasting the text instead.');
    } finally { setReading(false); }
  }
  function persist(remove = false) {
    if (remove && (!selected || !confirm('Remove this saved resume from this browser?'))) return;
    const current:Version[] = readLocal('resumes', []);
    if (!selected && current.length >= 20) { setMessage('Remove a resume before saving another.'); return; }
    if (selected && !current.some(item => item.id === selected.id && item.text === selected.text && item.name === selected.name)) {
      setMessage('Your saved resume changed in another tab. Reload before editing it.'); return;
    }
    if (!remove) {
      try {validateResumeText(version.text);}
      catch (error) { setFileError(error instanceof Error ? error.message : 'Check the resume text.');return; }
    }
    const next = { ...version, id:version.id || crypto.randomUUID(), name:resumeLabel(version.name.trim() || 'My resume').slice(0,80), updatedAt:Date.now() };
    const remaining = current.filter(item => item.id !== next.id);
    const updated = remove ? remaining : [next, ...remaining];
    try {
      const directory=readProfiles(),active=activeProfile(directory);
      if (active.id!==profile || JSON.stringify(active.resumes)!==JSON.stringify(versions)) throw new Error('Your profile or saved resume changed. Reload before editing it.');
      const defaultId=remove && active.defaultResumeId===next.id ? '' : !selected ? next.id : active.defaultResumeId;
      saveActiveResumes(directory,updated,defaultId);
      if(selected) pruneProfileSetup(readProfiles());
    } catch(error) {
      setFileError(error instanceof Error && error.name==='Error'?error.message:'Browser storage is full or unavailable.');
      return;
    }
    setVersions(updated);
    setBase(remove ? null : next);
    setMessage(remove ? 'Resume removed.' : 'Resume saved in this browser.');
  }
  const shared=selected && version.text===selected.text && preferredResume(versions)?.id===selected.id;
  return <details className="panel apply-option">
    <summary><FileText size={19}/> My resume
      <small>{shared && 'Profile default · '}{selected ? savedResumeLabel(selected,versions) : (version.text ? 'This session' : '')}</small><ChevronDown size={17}/></summary>
    <p className="muted">Jobs, Apply and Resume Studio share your <a href="/profile/#resume">Profile default</a>. Saving a new resume sets the default in this browser. Use a private device.</p>
    <fieldset disabled={reading}>
      {!!versions.length && <label>Saved version<select value={version.id} onChange={e => change(versions.find(item => item.id === e.target.value) ?? null)}>
        <option value="">New resume</option>{versions.map(item => <option key={item.id} value={item.id}>{savedResumeLabel(item,versions)}</option>)}
      </select></label>}
      <ResumeDrop label="Import a file · PDF, DOCX or TXT" disabled={reading} onFile={file=>void importFile(file)}/>
      {fileError && <p role="alert">{fileError}</p>}
      {warning && <p role="status" className="notice">{warning}</p>}
      <label>Resume text<textarea rows={5} maxLength={100000} placeholder="Or paste your resume here" value={version.text}
        onChange={e => change({ ...version, text:e.target.value })}/></label>
      <label>Resume name<input maxLength={80} placeholder="My resume" value={displayName}
        onChange={e => change({ ...version, name:e.target.value })}/></label>
      {(!selected || selected.text===version.text && selected.name===version.name) && <ResumeSave base={version} versions={versions}
        onSaved={(next,items)=>{setVersions(items);change(next);}}/>}
      <div className="actions">
        <button className="primary" disabled={!version.text.trim()} onClick={() => persist()}>{selected ? 'Update resume' : 'Save resume'}</button>
        {selected ? <button onClick={() => persist(true)}>Remove resume</button>
          : version.text && <button onClick={() => change(null)}>Clear text</button>}
      </div>
    </fieldset>
    {message && <p role="status" className="muted">{message}</p>}
  </details>;
}

function ProfilePreferences() {
  const [prefs]=useState(readJobPreferences);
  if(!prefs) return null;
  const {country,query,role,workplace,type,minSalary,currency,payPeriod}=prefs;
  const labels=[countries.get(country),new Map(roleOptions).get(role),query,new Map(workModes).get(workplace),
    employmentLabel(type),minSalary && currency+' '+minSalary+' per '+(payPeriod || 'year')+' minimum'];
  return <p className="muted apply-preferences"><a href="/profile/#preferences">Profile preferences</a> · {labels.filter(Boolean).join(' · ')}</p>;
}

// Reads one public posting after the applicant pastes its link. The isolated
// worker can reach only the Greenhouse and Ashby public boards.
type Posting={read:boolean,title?:string,company?:string,description?:string};
function readLink(postingLink:string,done:(result:Posting)=>void) {
  let worker:Worker|undefined;
  const stop=()=>{window.clearTimeout(timer);worker?.terminate();worker=undefined;};
  const finish=(result:Posting)=>{stop();done(result);};
  const timer=window.setTimeout(()=>finish({read:false}),15000);
  try {
    worker=new Worker(new URL('./lib/greenhouse-worker.ts',import.meta.url),{type:'module'});
    worker.onerror=event=>{event.preventDefault();finish({read:false});};
    worker.onmessage=({data})=>finish(data?.read===true && ['title','company','description'].every(key=>typeof data[key]==='string') ? data : {read:false});
    worker.postMessage({postingLink});
  } catch {finish({read:false});}
  return stop;
}

function AddJob({ start }:{ start:(job:ApplicationJob,manual:boolean) => void }) {
  const [publication,setPublication]=useState<ApplicationJob>();
  const [title, setTitle] = useState('');
  const [company, setCompany] = useState('');
  const [description, setDescription] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [reading,setReading]=useState(false);
  const [note,setNote]=useState('');
  const lever=leverDirectory.forPosting(url.trim());
  const link=lever || contactEndpoint(url.trim()) ? url.trim() : '';
  // Track ownership independently of the value. A user can type the same
  // company as the posting before or during the read, or edit an import.
  const manual=useRef({title:false,company:false,description:false});
  useEffect(()=>{
    const keep=manual.current;
    const typed=keep.title && keep.company && keep.description;
    setPublication(undefined);
    setNote('');setReading(!!link && !typed);
    if(!keep.title) setTitle('');
    if(!keep.company) setCompany('');
    if(!keep.description) setDescription('');
    if(!link || typed) return;
    if(lever) {
      const controller=new AbortController();
      const timer=window.setTimeout(async()=>{
        const job=await findPublication(link,controller.signal).catch(()=>undefined);
        if(controller.signal.aborted) return;
        setReading(false);
        if(!job) {
          setNote('No current authorized posting found. Paste the details below to prepare a manual application.');
          return;
        }
        setPublication(job);
        if(!keep.title) setTitle(job.title);
        if(!keep.company) setCompany(job.company);
        if(!keep.description) setDescription(job.description);
        setError('');
      },400);
      return ()=>{window.clearTimeout(timer);controller.abort();};
    }
    let stop=()=>{};
    const wait=window.setTimeout(()=>{stop=readLink(link,result=>{
      setReading(false);
      if(!result.read) {setNote('The posting could not be read. It may have closed. Paste the details below.');return;}
      const {title='',company='',description=''}=result;
      setTitle(now=>now.trim() ? now : title);
      setCompany(now=>now.trim() ? now : company);
      setDescription(now=>now.trim() ? now : description);
      setError('');setNote('Filled in from the posting. Check the company name before you start.');
    });},400);
    return ()=>{window.clearTimeout(wait);stop();};
  },[link,lever]);
  const current=publication && lever && publication.applyUrl===lever.intake && singleTarget(publication) &&
    !Object.values(manual.current).some(Boolean) && publication.title===title && publication.company===company &&
    publication.description===description ? publication : undefined;
  function submit(event:React.FormEvent) {
    event.preventDefault();
    if (!title.trim() || !company.trim() || !description.trim()) {
      setError('Enter a title, company and job description.'); return;
    }
    const applyUrl = safeHttps(url.trim());
    if (url.trim() && (!/^https:\/\//i.test(url.trim()) || !applyUrl || applyUrl.length > applicationUrlLimit)) {
      setError('Use a public HTTPS posting link up to 2,048 characters without sign-in details or a custom port, or leave it blank.'); return;
    }
    setError('');
    if(current && singleTarget(current)) { start(current,false); return; }
    start({ title:title.trim(), company:company.trim(), description:description.trim(),
      applyUrl, source:applyUrl ? new URL(applyUrl).hostname : '' },true);
  }
  return <form className="panel add-job" onSubmit={submit} autoComplete="off">
    <h2><BriefcaseBusiness size={20}/> Add a job</h2>
    <p className="muted">Paste a Greenhouse or Ashby job link to fill the details. For other sites, copy the posting below.</p>
    <label>Job link <small>(optional)</small><input type="url" maxLength={2048} placeholder="https://" value={url} onChange={e => { setUrl(e.target.value); setError(''); }}/></label>
    {url.trim() && !link && <p role="status" className="muted">{/^https:\/\/jobs(?:\.eu)?\.lever\.co\//i.test(url.trim())
      ? 'Lever restricts website imports. Copy the title, company and description from the posting.'
      : 'This link cannot fill job details here. Enter the title, company and description below.'}</p>}
    {publication && <p role="status" className="muted">{current ?
      'Matched the employer’s published job. Review your documents and approve before sending. Editing job details switches to manual application.' :
      'Your edits are preserved. Complete this application manually on the employer site.'}</p>}
    {(reading || note) && <p role="status" className="muted">{reading ? 'Reading the posting…' : note}</p>}
    <div className="columns">
      <label>Job title<input required maxLength={240} placeholder="QA Engineer" value={title} onChange={e => { manual.current.title=!!e.target.value.trim(); setTitle(e.target.value); }}/></label>
      <label>Company<input required maxLength={240} placeholder="Company name" value={company} onChange={e => { manual.current.company=!!e.target.value.trim(); setCompany(e.target.value); }}/></label>
    </div>
    <label>Job description<textarea required rows={7} maxLength={100000} placeholder="Paste the responsibilities and requirements from the posting"
      value={description} onChange={e => { manual.current.description=!!e.target.value.trim(); setDescription(e.target.value); }}/></label>
    {error && <p role="alert">{error}</p>}
    <button className="primary">Start application <ArrowRight size={16}/></button>
  </form>;
}

function Shortlist({ start }:{ start:(job:ApplicationJob) => void }) {
  const [saved, setSaved] = useState<Listing[]>(() => readLocal('saved', []).reverse());
  const [recent, setRecent] = useState<Listing[]>(() => readLocal('recent', []));
  const [limit, setLimit] = useState(4);
  const [notice,setNotice]=useState('');
  React.useSyncExternalStore(watchDevice,oneTapKey);
  useEffect(() => {
    const refresh = (event:StorageEvent) => {
      if (!event.key || event.key === 'careerkit:saved') setSaved(readLocal('saved', []).reverse());
      if (!event.key || event.key === 'careerkit:recent') setRecent(readLocal('recent', []));
    };
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);
  const records=readLocal('tracker',[]);
  const savedIds = new Set(saved.map(job => job.id));
  const jobs = [...saved, ...recent.filter(job => !savedIds.has(job.id))].filter(job => !isExpired(job));
  return <section className="panel shortlist">
    <h2>Saved and recent jobs</h2>
    {notice && <p role="status">{notice}</p>}
    {jobs.length === 0 && <p className="muted">Jobs you save or open while browsing will appear here.</p>}
    {jobs.slice(0,limit).map(job => {
      const saved = savedIds.has(job.id);
      const url = safeHttps(job.applyUrl);
      return <article key={job.id}>
        {saved ? <Bookmark size={17} aria-label="Saved"/> : <Clock3 size={17} aria-label="Recently viewed"/>}
        <div><h3>{job.title}</h3>{job.company} · {url
          ? <a href={url} target="_blank" rel="noopener noreferrer">{job.source} <ArrowUpRight size={12}/></a>
          : job.source}</div>
        <JobAction job={job} records={records} detail disabled={false} notice={setNotice} changed={()=>{}} prepare={()=>{
          if (isExpired(job)) { setNotice(job.title+' has expired.'); return; }
          setNotice(''); start(job);
        }}/>
      </article>;
    })}
    {jobs.length > limit ? <button onClick={() => setLimit(limit+8)}>Show more jobs</button>
      : <a href="/jobs/">Browse jobs <ArrowRight size={15}/></a>}
  </section>;
}

export default function ApplyPage({pilot=false}:{pilot?:boolean}) {
  const [versions, setVersions] = useState<Version[]>(() => readLocal('resumes', []));
  const [base, setBase] = useState<Version | null>(()=>preferredResume(versions));
  const [job, setJob] = useState<ApplicationJob | null>(null);
  const [manualEntry,setManualEntry]=useState(false);
  const [auto,setAuto] = useState(() => location.hash === '#auto' || (location.hash !== '#single' && (pilot || !!readSession())));
  // Switching modes within this page keeps the same queue and in-memory
  // resume. Starting a separate draft or changing its source releases it.
  const [keepQueue,setKeepQueue]=useState(auto);
  useSharedDefault(base,versions,setBase,setVersions,keepQueue || !!job);
  function openJob(next:ApplicationJob,manual:boolean) {
    setKeepQueue(false);setManualEntry(manual);setJob(next);
  }
  const modes=<div className="mode-switch" role="group" aria-label="Application mode">
    <button aria-pressed={!auto} onClick={() => setAuto(false)}>One job</button>
    <button aria-pressed={auto} onClick={() => {setKeepQueue(true);setAuto(true);}}><Zap size={15}/> Review queue</button>
  </div>;
  return <div className="wrap apply-page" spellCheck={false}>
    {keepQueue && <WorkspaceRoute name="Review queue" backLabel="Back to one job"
      onBack={()=>{setAuto(false);setKeepQueue(false);}}>
      <AutoApply compact={!auto} heading={pilot?'Autopilot':'Apply'} modes={modes}
        base={base} setBase={setBase} versions={versions} setVersions={setVersions}/>
    </WorkspaceRoute>}
    {!auto && <>
    <div className="sky-banner compact apply-banner">
      <h1>Apply</h1>
      <p>Choose a job or paste a link below. Review your drafts here and submit on the employer’s form. The review queue only prepares drafts.</p>
    </div>
    <div className="pilot-summary">{modes}</div>
    <ProfilePreferences/>
    <div className="apply-grid">
      <AddJob start={openJob}/>
      <div>
        <MyResume versions={versions} setVersions={setVersions} base={base} setBase={next=>{setKeepQueue(false);setBase(next);}}/>
        <Shortlist start={next=>openJob(next,false)}/>
      </div>
    </div>
    </>}
        <AnswerBank/>
        <details className="panel apply-option auto-install">
          <summary><Puzzle size={19}/> Desktop autofill <small>Optional</small><ChevronDown size={17}/></summary>
          <p className="muted">On desktop Chrome, unzip the file. Open <code>chrome://extensions</code>, enable Developer mode and choose Load unpacked. Select the extracted folder.</p>
          <p className="muted">For direct jobs, reload this page after installation. On supported Greenhouse, Lever and Ashby forms choose Open form with extension after review. For manual transfers, expand Desktop extension and choose Share with extension. In the popup, choose Import from AspirantsForYou, then confirm the application. To match outcomes with Tracker, opt in to keeping the posting link.</p>
          <p className="muted">On a permitted form, open the extension, answer any missing questions and choose Approve and fill. Check the fields and files, submit on the employer’s site, then reopen the toolbar to check for a receipt. Choose Review result in Apply when offered and confirm before updating Tracker.</p>
          <a href="/aspirantsforyou-extension.zip" download><Download size={16}/> Download extension ZIP</a>
          <ExtensionIntegrity/>
        </details>
    {job && <WorkspaceRoute name="Application editor" backLabel="Back to job" onBack={()=>setJob(null)}>
      <Apply job={job} manualEntry={manualEntry} versions={versions} setVersions={setVersions} base={base} setBase={setBase} close={() => setJob(null)} tracked={isTracked(job)}/>
    </WorkspaceRoute>}
  </div>;
}
