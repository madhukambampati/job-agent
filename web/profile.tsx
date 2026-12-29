import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { BriefcaseBusiness, Check, ChevronDown, ContactRound, Download, ListChecks, LockKeyhole, Plus, Save, Search, Trash2, Upload } from 'lucide-react';
import type { Version } from './apply';
import ResumeStart, { preferredResume } from './resume-start';
import { savedResumeLabel } from '../extension/resume-name.mjs';
import { oneTapKey } from './lib/one-tap.mjs';
import { countries,roleOptions } from './lib/jobs.mjs';
import { activeJobFields, jobFields, splitJobFields, workModes } from './lib/job-preferences.mjs';
import { discoveryOptions } from './lib/discovery.mjs';
import { employmentLabel,employmentOptions } from './lib/employment.mjs';
import { bankFields } from './lib/records.mjs';
import { contactSuggestions } from './lib/contact-suggestions.mjs';
import { download } from './lib/local.mjs';
import { activeProfile, backupLimit, deleteProfile, detailFields, editProfile, exportProfiles, importProfiles,
  maxProfiles, newProfile, profileKeys, readProfiles, saveProfiles } from './lib/profiles.mjs';
import './profile.css';

type Candidate = {
  id:string, label:string, details:Record<string,string>, bank:Record<string,string>,
  resumes:Version[], defaultResumeId:string
};
type Directory = {version:number, activeId:string, items:Candidate[]};
const labels:Record<string,string> = {...bankFields, ...detailFields, authorization:'Work authorization',
  years:'Years per skill',screening:'Screening answers'};
const active = (directory:Directory):Candidate => activeProfile(directory);
const errorText = (error:unknown) => error instanceof Error && error.name==='Error'
  ? error.message : 'Your browser could not access local storage.';
const fileHelp = 'Profiles contain private answers and saved resume text. Keep your backup somewhere safe.';

export default function Profile() {
  const [directory] = useState<Directory|null>(()=>{
    try { return readProfiles(); } catch { return null; }
  });
  return <section className="wrap profile-page">
    <h1>Profile</h1>
    <p className="muted"><LockKeyhole size={16}/> Profiles stay in this browser. Anyone sharing it can read your saved details.</p>
    {directory ? <Editor initial={directory}/> : <div className="panel">
      <p role="alert">Couldn’t read your local profiles. Check storage access and your saved answers and resumes in <a href="/apply/">Apply</a>. Your data hasn’t changed.</p>
      <button onClick={()=>location.reload()}>Reload profiles</button>
    </div>}
  </section>;
}

function BackupReview({directory,restore,cancel}:{directory:Directory,restore:()=>void,cancel:()=>void}) {
  return <section className="panel pf-backup">
    <h2>Review profile backup</h2>
    <p className="muted">Restoring replaces all profiles, saved resumes and the Answer bank. Tracker records and saved jobs stay as they are.</p>
    {directory.items.map(item=><details key={item.id}>
      <summary>{item.label} {item.id===directory.activeId && '· Active'} · {item.resumes.length} saved</summary>
      <dl>{Object.entries({...item.bank,...item.details}).filter(([,value])=>value).map(([key,value])=>
        <div key={key}><dt>{labels[key]}</dt><dd>{value}</dd></div>)}</dl>
      {item.resumes.map(resume=><details key={resume.id}><summary>{savedResumeLabel(resume,item.resumes)}
        {resume.id===item.defaultResumeId && ' · Default'}</summary><pre>{resume.text}</pre></details>)}
    </details>)}
    <div className="actions"><button className="primary" onClick={restore}>Restore profiles</button><button onClick={cancel}>Cancel import</button></div>
  </section>;
}

function Editor({initial}:{initial:Directory}) {
  const [directory,setDirectory] = useState(initial);
  const current = active(directory);
  const [draft,setDraft] = useState(current);
  const [base,setBase] = useState<Version|null>(()=>preferredResume(current.resumes));
  const [backup,setBackup] = useState<Directory|null>(null);
  const [loading,setLoading] = useState(false);
  const [pickerVersion,setPickerVersion] = useState(0);
  const [stale,setStale] = useState(false);
  const [notice,setNotice] = useState('');
  const [error,setError] = useState('');
  const creating = current.id!==draft.id;
  // Focus as part of mounting the editor. A later animation frame can steal
  // focus from the next field when a user tabs or pastes quickly.
  useLayoutEffect(()=>{
    if (creating) document.getElementById('pf-label')?.focus();
  },[creating]);
  const changed = creating || draft.label!==current.label || draft.bank!==current.bank || draft.details!==current.details;
  const suggestions = useMemo(()=>Object.entries(contactSuggestions(base?.text ?? '')).filter(([key,value])=>value!==draft.bank[key]),[base,draft.bank]);

  useEffect(()=>{
    function focusStep() {
      if(!['#preferences','#resume'].includes(location.hash)) return;
      const step=document.getElementById(location.hash.slice(1));
      if(step instanceof HTMLDetailsElement) step.open=true;
      step?.scrollIntoView({block:'start'});
      step?.focus({preventScroll:true});
    }
    focusStep();
    window.addEventListener('hashchange',focusStep);
    return ()=>window.removeEventListener('hashchange',focusStep);
  },[]);
  useEffect(()=>{
    function onStorage(event:StorageEvent) {
      if (event.key==='careerkit:jobPreferences' || event.key==='careerkit:focusCountry') {
        // Jobs updates just these two keys. Rebase the draft on that narrow
        // change, leaving sensitive fields under the existing stale guard.
        const {jobs,other}=splitJobFields(current.details);
        const latest:Record<string,string>=activeJobFields();
        if (JSON.stringify(jobs)===JSON.stringify(latest)) return;
        const updated={...current,details:{...other,...latest}};
        setDirectory({...directory,items:directory.items.map(item=>item===current ? updated : item)});
        if (!creating) {
          const details={...draft.details};
          const pay=['minSalary','currency','payPeriod'];
          const changedField=(key:string)=>(current.details[key]??'')!==(latest[key]??'');
          // Keep pay amount, currency and period together.
          for (const key of Object.keys(jobFields)) {
            if (!changedField(key) && !(pay.includes(key) && pay.some(changedField))) continue;
            if (Object.hasOwn(latest,key)) details[key]=latest[key];
            else delete details[key];
          }
          setDraft({...draft,details:draft.details===current.details ? updated.details : details});
          setNotice('Job preferences updated in another tab. Your other edits are still here.');
        }
        return;
      }
      if (!event.key || profileKeys.includes(event.key.replace(/^careerkit:/,''))) setStale(true);
    }
    function restore(event:PageTransitionEvent) { if (event.persisted) location.reload(); }
    window.addEventListener('storage',onStorage);
    window.addEventListener('pageshow',restore);
    return ()=>{ window.removeEventListener('storage',onStorage);window.removeEventListener('pageshow',restore); };
  },[directory,draft]);
  useEffect(()=>{
    if (!changed || stale) return;
    function beforeLeave(event:BeforeUnloadEvent) { event.preventDefault();event.returnValue=true; }
    window.addEventListener('beforeunload',beforeLeave);
    return ()=>window.removeEventListener('beforeunload',beforeLeave);
  },[changed,stale]);
  useEffect(()=>{
    if (error) document.querySelector('.pf-save [role=alert]')?.scrollIntoView({block:'nearest'});
  },[error]);

  function announce(message='') { setNotice(message);setError(''); }
  function fail(cause:unknown) { setError(errorText(cause));setNotice(''); }
  function show(next:Directory, message:string, selected=preferredResume(active(next).resumes)) {
    setDirectory(next);setDraft(active(next));setBase(selected);setBackup(null);announce(message);
  }
  function discard() {
    return !(changed || base && !base.id) || confirm('Discard your unsaved profile edits and temporary resume?');
  }
  function add() {
    if (!discard()) return;
    setDraft(newProfile(''));setBase(null);setBackup(null);announce();
  }
  function useProfile(item:Candidate) {
    if (item.id===current.id) { if (discard()) show(directory,'Changes discarded.');return; }
    if (!discard() || !confirm('Use “'+item.label+'” for new applications? This switches the Answer bank and saved resumes. Your other profiles stay saved.')) return;
    try { show(saveProfiles({...directory,activeId:item.id},directory),'Active profile changed. Start new applications with this profile.'); }
    catch (cause) { fail(cause); }
  }
  function save() {
    try {
      const next=editProfile(directory,draft);
      if (creating && !confirm('Save and use “'+draft.label.trim()+'”? Your current answers and saved resumes will stay in “'+current.label+'”.')) return;
      const result=saveProfiles(next,directory);
      show(result,'Profile saved. New applications can use these answers after review.',base);
    } catch (cause) { fail(cause); }
  }
  function remove(all=false) {
    const next=all ? null : deleteProfile(directory,current.id);
    const prompt=all ? 'Delete all profiles, their saved resumes and your Answer bank?' :
      'Delete “'+current.label+'” with its resumes and answers?'+(next ? ' “'+active(next).label+'” will become active.' : '');
    if (!confirm(prompt+' This cannot be undone. Tracker records and downloaded copies stay separate.')) return;
    try {
      show(saveProfiles(next,directory),all ? 'All local profiles removed.' : 'Profile removed.');
      setPickerVersion(v=>v+1);
    }
    catch (cause) { fail(cause); }
  }
  function exportAll() {
    try {
      download('aspirantsforyou-profiles.json',exportProfiles(directory),'application/json');
      announce('Exported saved profiles. Unsaved edits and temporary resumes are excluded.');
    } catch (cause) { fail(cause); }
  }
  async function chooseBackup(file?:File) {
    if (!file) return;
    setLoading(true);announce();setBackup(null);
    try {
      if (file.size>backupLimit) throw new Error('Choose a profile backup of up to 8 MB.');
      setBackup(importProfiles(await file.text()));
      requestAnimationFrame(()=>document.getElementById('pf-review')?.scrollIntoView({block:'nearest'}));
    } catch (cause) { fail(cause); }
    finally { setLoading(false); }
  }
  function restoreBackup() {
    if (!backup || !confirm('Replace all local profiles, saved resumes and answers with this backup? Unsaved edits will be discarded.')) return;
    try {
      show(saveProfiles(backup,directory),'Profiles restored. Review the active profile before applying.');
      setPickerVersion(v=>v+1);
    }
    catch (cause) { fail(cause); }
  }
  function syncResumes(next:Version|null) {
    try {
      const fresh=readProfiles();
      const item=active(fresh);
      if (item.id!==current.id || JSON.stringify({...item,resumes:[],defaultResumeId:''})!==JSON.stringify({...current,resumes:[],defaultResumeId:''})) {
        setStale(true);return;
      }
      setDirectory(fresh);setBase(next);
      setDraft(changed ? {...draft,resumes:item.resumes,defaultResumeId:item.defaultResumeId} : item);
      announce();
    } catch (cause) { fail(cause); }
  }
  function removeResume(item:Version) {
    if (!confirm('Delete this saved resume from “'+current.label+'”? Reviewed applications in Tracker keep their own copies.')) return;
    try {
      const resumes=current.resumes.filter(saved=>saved.id!==item.id);
      const updated={...current,resumes,defaultResumeId:item.id===current.defaultResumeId ? '' : current.defaultResumeId};
      saveProfiles(editProfile(directory,updated),directory);
      syncResumes(base?.id===item.id ? preferredResume(resumes) : base);
    } catch (cause) { fail(cause); }
  }
  function update(key:string,value:string) {
    const group=Object.hasOwn(detailFields,key) ? 'details' : 'bank';
    setDraft(previous=>({...previous,[group]:{...previous[group],[key]:value}}));
    announce();
  }
  function choices(key:string,options:readonly (readonly string[])[],empty='') {
    return <label>{labels[key]}<select value={draft.details[key]||''}
      onChange={event=>update(key,event.target.value)}>
      {empty && <option value="">{empty}</option>}
      {options.map(([value,title])=><option key={value} value={value}>{title}</option>)}
    </select></label>;
  }
  function field(key:string,rows=0,placeholder='') {
    const props={value:draft[Object.hasOwn(detailFields,key) ? 'details':'bank'][key] ?? '',
      onChange:(event:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement>)=>update(key,event.target.value),
      placeholder,autoComplete:'off'};
    const type=['github','portfolio','linkedin'].includes(key) ? 'url' : ['email','tel'].includes(key) ? key : 'text';
    return <label key={key}>{labels[key]}
      {rows ? <textarea {...props} maxLength={12000} rows={rows}/> : <input {...props} type={type} maxLength={240}/>}
    </label>;
  }
  if (stale) return <div className="panel">
    <p role="alert">A profile or resume changed in another tab. Reload to use the latest copy. Unsaved changes on this page will be lost.</p>
    <button onClick={()=>location.reload()}>Reload profiles</button>
  </div>;
  return <div className="pf-layout" spellCheck={false}>
    <aside>
      <div className="panel pf-list">
        <h2>Profiles</h2>
        {directory.items.map(item=><button key={item.id} aria-pressed={!creating && item.id===current.id}
          disabled={!creating && item.id===current.id} onClick={()=>useProfile(item)}>
          <span>{item.label}<small>{item.id===current.id ? 'Active' : 'Switch profile'}</small></span>
          {item.id===current.id && <Check size={18} aria-hidden="true"/>}
        </button>)}
        <button className="pf-new" onClick={add} disabled={creating || directory.items.length>=maxProfiles}><Plus size={17}/> New profile</button>
      </div>
      <details className="panel pf-tools">
        <summary>Backup and privacy</summary>
        <p>{fileHelp}</p>
        <button onClick={exportAll}><Download size={16}/> Export profiles</button>
        <label className="pf-import"><Upload size={16}/> Import profiles
          <input type="file" disabled={loading} accept=".json,application/json" onChange={event=>{
            void chooseBackup(event.target.files?.[0]);event.target.value='';
          }}/>
        </label>
        <button className="pf-danger" onClick={()=>remove(true)}><Trash2 size={16}/> Delete all profiles</button>
      </details>
    </aside>
    <div className="pf-editor">
      {backup && <div id="pf-review"><BackupReview directory={backup} restore={restoreBackup} cancel={()=>setBackup(null)}/></div>}
      <div className="panel pf-name">
        <label htmlFor="pf-label">Profile label<input id="pf-label" value={draft.label} autoComplete="off" maxLength={64}
          placeholder="Give this profile a name" onChange={event=>{setDraft({...draft,label:event.target.value});announce();}}/></label>
        <p className="muted">{creating ? 'Save this new profile to add resumes. Your other profiles stay separate.' :
          'Use this profile for new applications in Jobs and Apply. You choose what to share each time.'}</p>
      </div>
      {!creating && <>
        <div id="resume" tabIndex={-1}>
          <h2>Default resume</h2>
          <p>Jobs, Apply and Resume Studio use this profile’s default. Your saved applications keep the version you reviewed.</p>
          {oneTapKey() && <p>1-tap Apply keeps your separately approved original file. Update it in <a href="/one-tap/#settings">1-tap settings</a>.</p>}
          <ResumeStart shared key={current.id+'-'+pickerVersion} versions={current.resumes} base={base} onChange={syncResumes}/>
        </div>
        {base && !base.id && <p className="muted">Choose Save as default to keep this resume. Saving your profile alone won’t store it.</p>}
        {!!current.resumes.length && <details className="panel pf-versions">
          <summary>Saved resumes · {current.resumes.length}</summary>
          {current.resumes.map(item=><details key={item.id}><summary>{savedResumeLabel(item,current.resumes)}{item.id===preferredResume(current.resumes)?.id && ' · Default'}</summary>
            <pre>{item.text}</pre><button className="pf-danger" onClick={()=>removeResume(item)}>Remove resume</button></details>)}
        </details>}
      </>}
      <details className="panel pf-section" id="preferences" tabIndex={-1}>
        <summary><Search size={19}/> Job preferences <ChevronDown size={17}/></summary>
        <p>Jobs remembers these filters. Put your first choice first if you list several titles or locations.</p>
        <div className="columns">
          {choices('jobCountry',[...countries],'Choose a country')}
          {choices('role',roleOptions,'All roles')}
          {choices('workplace',workModes,'Any work mode')}
          {choices('type',employmentOptions.map(key=>[key,employmentLabel(key)]),'Any employment type')}
          {field('titles',2,'SDET, QA engineer')}{field('locations',2,'Toronto, Canada')}
          <label>Minimum pay<input type="number" inputMode="decimal" min="0" step="any" placeholder="85000"
            value={draft.details.minSalary||''} onChange={event=>update('minSalary',event.target.value)}/></label>
          <label>Pay currency<input maxLength={3} autoComplete="off" placeholder="CAD"
            value={draft.details.currency||''} onChange={event=>update('currency',event.target.value.toUpperCase())}/></label>
          {choices('payPeriod',discoveryOptions.payPeriod,'Any · annual for amounts')}
        </div>
        <p>Minimum pay filters listings in your chosen currency. It never changes the salary expectation you give an employer.</p>
        <div className="columns">{field('salary',0,'CAD 95000/year')}{field('notice')}{field('availability')}{field('relocation')}</div>
        <p>Work authorization and sponsorship are for manual review only. Leave out document numbers and sensitive details.</p>
        <div className="columns">{field('authorization')}{field('sponsorship')}</div>
      </details>
      <section className="panel pf-contact">
        <h2><ContactRound size={20}/> Contact details</h2>
        <p>These fields and your screening answers update the Answer bank in Apply. Keep passwords, identification numbers and banking details out of your profile.</p>
        {base && <p className="muted">Check each suggestion before saving. Enter profile links manually if the resume only shows a label or icon.</p>}
        {!!suggestions.length && <details className="pf-hints">
          <summary>Review details found in your resume · {suggestions.length}</summary>
          {suggestions.some(([field])=>field==='linkedin' || field==='github') &&
            <p>AspirantsForYou adds HTTPS to visible profile addresses that omit it.</p>}
          {suggestions.map(([key,value])=><div key={key}><span><b>{labels[key]}</b>{value}</span>
            <button onClick={()=>{
              if (!draft.bank[key] || confirm('Replace the current '+labels[key].toLowerCase()+' with the suggested value?')) update(key,value!);
            }}>{draft.bank[key] ? 'Replace' : 'Use'} {labels[key].toLowerCase()}</button></div>)}
        </details>}
        <div className="columns">{['name','email','tel','city','country','linkedin','github','portfolio'].map(key=>field(key))}</div>
        <details open={draft.bank.givenName || draft.bank.familyName ? true : undefined}>
          <summary>First and last name for separate form fields</summary>
          <div className="columns">{field('givenName')}{field('familyName')}</div>
        </details>
      </section>
      <details className="panel pf-section">
        <summary><BriefcaseBusiness size={19}/> Career history <ChevronDown size={17}/></summary>
        <p>These notes stay in your profile. Add experience to a resume yourself before using it in an application.</p>
        {field('summary',3)}{field('employment',6)}{field('education',4)}
        <div className="columns">{field('skills',3)}{field('languages',3)}</div>
        {field('certifications',3)}
      </details>
      <details className="panel pf-section">
        <summary><ListChecks size={19}/> Screening answers <ChevronDown size={17}/></summary>
        <p>Use one line per entry, separated by a vertical bar. Save up to 25 entries in total. Leave legal and sensitive questions for the employer form.</p>
        {field('years',3,'Skill | Years')}{field('screening',5,'Exact question | Answer')}
      </details>
      <div className="panel pf-save">
        {error && <p role="alert">{error}</p>}
        <p role="status">{notice || (changed ? 'Unsaved changes' : 'All fields are optional except the profile label.')}</p>
        <div className="actions">
          <button className="primary" disabled={loading || !!backup} onClick={save}><Save size={16}/>{creating ? 'Save and use profile' : 'Save profile'}</button>
          {changed && <button onClick={()=>{if(discard()) show(directory,'Changes discarded.');}}>Cancel edits</button>}
          {!creating && <button className="pf-danger" onClick={()=>remove()}>Delete profile</button>}
        </div>
      </div>
    </div>
  </div>;
}
