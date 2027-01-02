import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { BriefcaseBusiness, Check, ChevronDown, ContactRound, Download, FileText, ListChecks, LockKeyhole, Plus, Save, Search, ShieldCheck, Trash2, Upload } from 'lucide-react';
import type { Version } from './apply';
import ResumeFacts from './resume-facts';
import ResumeStart, { preferredResume } from './resume-start';
import { savedResumeLabel } from '../extension/resume-name.mjs';
import { maxResumeBytes, oneTapKey, watchDevice, pair, profileSetup, pruneProfileSetup, readResume, readSetup, requestFor,
  resumeFile, saveSetup, setupBelongsToProfile, setupReady } from './lib/one-tap.mjs';
import { withDefaultUpload } from './lib/resume-choice.mjs';
import { OwnerAccess,ownerSignIn } from './owner-access';
import { OwnerFacts } from './owner-facts';
import { pendingTap } from './lib/pending-tap.mjs';
import { countries,roleOptions } from './lib/jobs.mjs';
import { activeJobFields, jobFields, splitJobFields, workModes } from './lib/job-preferences.mjs';
import { discoveryOptions } from './lib/discovery.mjs';
import { employmentLabel,employmentOptions } from './lib/employment.mjs';
import { bankFields } from './lib/records.mjs';
import { contactSuggestions } from './lib/contact-suggestions.mjs';
import {Vault} from './profile-vault';
import { download, readLocal } from './lib/local.mjs';
import { activeProfile, backupLimit, deleteProfile, detailFields, editProfile, exportProfiles, importProfiles,
  maxProfiles, newProfile, profileKeys, readProfiles, saveProfiles } from './lib/profiles.mjs';
import './profile.css';

type Candidate = {
  id:string, label:string, details:Record<string,string>, bank:Record<string,string>,
  resumes:Version[], defaultResumeId:string
};
export type Directory = {version:number, activeId:string, items:Candidate[]};
const labels:Record<string,string> = {...bankFields, ...detailFields, authorization:'Work authorization',
  years:'Years per skill',screening:'Screening answers'};
const active = (directory:Directory):Candidate => activeProfile(directory);
const errorText = (error:unknown) => error instanceof Error && error.name==='Error'
  ? error.message : 'Your browser could not access local storage.';
const fileHelp = 'Profiles contain private answers and saved resume text. Keep your backup somewhere safe.';

export default function Profile({invite=''}={}) {
  const [directory] = useState<Directory|null>(()=>{
    try { return readProfiles(); } catch { return null; }
  });
  return <section className="wrap profile-page">
    <div className="pf-heading">
      <h1>Profile</h1>
      <p><LockKeyhole size={15}/> Saved in this browser. Anyone using it can read your details.</p>
    </div>
    {directory ? <Editor initial={directory} invite={invite}/> : <div className="panel">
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

function Editor({initial,invite}:{initial:Directory,invite:string}) {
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
  const device=React.useSyncExternalStore(watchDevice,oneTapKey);
  const owner=!creating && !!(device||invite);
  const canEnable=owner && readLocal('oneTapAuto',{})?.on!==true;
  // Only a successful Profile import can provide an original file. Other
  // pages and backups contain text, which is never sent as a substitute.
  const [original,setOriginal]=useState<{file:File,version:Version}|null>(null);
  const [approved,setApproved]=useState(false);
  const [importing,setImporting]=useState(false);
  const onReading=React.useCallback((busy:boolean)=>{
    setImporting(busy);
    if(busy) setApproved(false);
  },[]);
  const [enabling,setEnabling]=useState(false);
  const [destination,setDestination]=useState('');
  const existing=useMemo(()=>{
    if(!device || !setupBelongsToProfile()) return null;
    return {resume:readResume(),setup:readSetup()};
  },[device,current]);
  const approvedName=useMemo(()=>device&&setupReady()?readResume()?.name:'',[device,current]);
  const ready=!!approvedName;
  const requiredContact=['givenName','familyName','email','tel'];
  const missingContact=requiredContact.some(key=>!draft.bank[key]?.trim());
  const [facts,setFacts]=useState<Record<string,any>>({});
  useEffect(()=>{
    setApproved(false);
    setFacts(existing ? {...existing.setup.facts,province:existing.setup.person.province} : {});
  },[current.id,creating,existing]);
  useEffect(()=>{if(destination) location.replace(destination);},[destination]);
  const exact=base?.id && preferredResume(current.resumes)?.id===base.id;
  const uploaded=original?.version===base && (exact || !base?.id) ? original?.file : undefined;
  const validFile=uploaded && /\.(pdf|docx)$/i.test(uploaded.name) && uploaded.size<=maxResumeBytes;
  const filename=uploaded ? validFile && uploaded.name : exact && existing?.resume?.name;
  const staged=!!(canEnable && validFile && base && !base.id);
  // Focus as part of mounting the editor. A later animation frame can steal
  // focus from the next field when a user tabs or pastes quickly.
  useLayoutEffect(()=>{
    if (creating) document.getElementById('pf-label')?.focus();
  },[creating]);
  const changed = creating || draft.label!==current.label || draft.bank!==current.bank || draft.details!==current.details;
  const suggestions = useMemo(()=>Object.entries(contactSuggestions(base?.text ?? '')).filter(([key,value])=>value!==draft.bank[key]),[base,draft.bank]);

  useEffect(()=>{
    function focusStep() {
      if(!['#preferences','#resume','#direct','#owner','#contact'].includes(location.hash)) return;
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
    if ((!changed && !staged) || stale || enabling) return;
    function beforeLeave(event:BeforeUnloadEvent) { event.preventDefault();event.returnValue=true; }
    window.addEventListener('beforeunload',beforeLeave);
    return ()=>window.removeEventListener('beforeunload',beforeLeave);
  },[changed,staged,stale,enabling]);
  useEffect(()=>{
    if (error) document.querySelector('.pf-save [role=alert]')?.scrollIntoView({block:'nearest'});
  },[error]);

  function announce(message='') { setNotice(message);setError(''); }
  function fail(cause:unknown) { setError(errorText(cause));setNotice(''); }
  function show(next:Directory, message:string, selected=preferredResume(active(next).resumes)) {
    setOriginal(null);setApproved(false);
    setDirectory(next);setDraft(active(next));setBase(selected);setBackup(null);announce(message);
  }
  function discard() {
    return !(changed || base && !base.id) || confirm('Discard your unsaved profile edits and temporary resume?');
  }
  function add() {
    if (!discard()) return;
    setOriginal(null);setApproved(false);
    setDraft(newProfile(''));setBase(null);setBackup(null);announce();
  }
  function useProfile(item:Candidate) {
    if (item.id===current.id) { if (discard()) show(directory,'Changes discarded.');return; }
    if (!discard() || !confirm('Use “'+item.label+'” for new applications? This switches the Answer bank and saved resumes. Your other profiles stay saved.')) return;
    try { show(saveProfiles({...directory,activeId:item.id},directory),'Active profile changed. Start new applications with this profile.'); }
    catch (cause) { fail(cause); }
  }
  function save() {
    if(enabling || importing) return;
    if(approved && canEnable) {void enableDirect();return;}
    try {
      const next=editProfile(directory,draft);
      if (creating && !confirm('Save and use “'+draft.label.trim()+'”? Your current answers and saved resumes will stay in “'+current.label+'”.')) return;
      const result=saveProfiles(next,directory);
      show(result,base && !base.id
        ? 'Profile details saved. Your resume is still temporary in this tab.'
        : 'Profile saved. New applications can use these answers after review.',base);
      if(uploaded) setOriginal(original);
    } catch (cause) { fail(cause); }
  }
  async function enableDirect() {
    if(!filename) return fail(new Error('Upload a PDF or DOCX under 1 MB and save it as your default resume.'));
    setEnabling(true);announce();
    try {
      const next=editProfile(directory,staged ? withDefaultUpload(draft,base) : draft);
      const resume=uploaded ? await resumeFile(uploaded) : existing?.resume;
      if(!resume) throw new Error('Choose the original PDF or DOCX first.');
      const setup=profileSetup(active(next),facts,true);
      // Check the complete outgoing shape without sending a job. The
      // live profile binding is checked after the local write below.
      const {binding,...values}=setup;
      requestFor({applyUrl:'https://job-boards.greenhouse.io/example/jobs/1',title:'Check',company:'Check'},values,resume);
      if(device!==oneTapKey()) throw new Error('Owner access changed. Reload Profile.');
      if(!device) await pair(invite);
      if(!oneTapKey() || readLocal('oneTapAuto',{})?.on===true) throw new Error('Check your current settings before changing the approved file.');
      const result=saveProfiles(next,directory);
      show(result,'Profile saved.');
      if(!saveSetup(resume,setup) || !setupReady()) throw new Error('Profile saved. Could not enable Apply. Check available storage and choose the original again.');
      setDestination(pendingTap()?'/one-tap/#jobs':'/jobs/');
    } catch(cause) {fail(cause);setEnabling(false);}
  }
  function remove(all=false) {
    const next=all ? null : deleteProfile(directory,current.id);
    const prompt=all ? 'Delete all profiles, their saved resumes and your Answer bank?' :
      'Delete “'+current.label+'” with its resumes and answers?'+(next ? ' “'+active(next).label+'” will become active.' : '');
    if (!confirm(prompt+' This cannot be undone. Tracker records and downloaded copies stay separate.')) return;
    try {
      const result=saveProfiles(next,directory);
      pruneProfileSetup(all?null:result);
      show(result,all ? 'All local profiles removed.' : 'Profile removed.');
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
      const restored=saveProfiles(backup,directory);
      pruneProfileSetup(null);
      show(restored,'Profiles restored. Review the active profile before applying.');
      setPickerVersion(v=>v+1);
    }
    catch (cause) { fail(cause); }
  }
  function syncResumes(next:Version|null) {
    setOriginal(null);setApproved(false);
    try {
      const fresh=readProfiles();
      const item=active(fresh);
      if (item.id!==current.id || JSON.stringify({...item,resumes:[],defaultResumeId:''})!==JSON.stringify({...current,resumes:[],defaultResumeId:''})) {
        setStale(true);return;
      }
      setDirectory(fresh);setBase(next);
      // File extraction may finish after a contact edit. Merge into the
      // latest draft so those contact edits survive.
      setDraft(previous=>previous===current ? item :
        {...previous,resumes:item.resumes,defaultResumeId:item.defaultResumeId});
      announce();
    } catch (cause) { fail(cause); }
  }
  function removeResume(item:Version) {
    if (!confirm('Delete this saved resume from “'+current.label+'”? Reviewed applications in Tracker keep their own copies.')) return;
    try {
      const resumes=current.resumes.filter(saved=>saved.id!==item.id);
      const updated={...current,resumes,defaultResumeId:item.id===current.defaultResumeId ? '' : current.defaultResumeId};
      pruneProfileSetup(saveProfiles(editProfile(directory,updated),directory));
      syncResumes(base?.id===item.id ? preferredResume(resumes) : base);
    } catch (cause) { fail(cause); }
  }
  function update(key:string,value:string) {
    setApproved(false);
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
      placeholder,autoComplete:'off','aria-required':canEnable && requiredContact.includes(key) || undefined};
    const type=['github','portfolio','linkedin'].includes(key) ? 'url' : ['email','tel'].includes(key) ? key : 'text';
    return <label key={key}>{labels[key]}
      {rows ? <textarea {...props} maxLength={12000} rows={rows}/> : <input {...props} type={type} maxLength={240}/>}
    </label>;
  }
  if (stale) return <div className="panel">
    <p role="alert">A profile or resume changed in another tab. Reload to use the latest copy. Unsaved changes on this page will be lost.</p>
    <button onClick={()=>location.reload()}>Reload profiles</button>
  </div>;
  const profileName=<div className="panel pf-name">
    <label htmlFor="pf-label">Profile label<input id="pf-label" value={draft.label} autoComplete="off" maxLength={64}
      placeholder="Give this profile a name" onChange={event=>{setDraft({...draft,label:event.target.value});announce();}}/></label>
    <p className="muted">{creating ? 'Save this new profile to add resumes. Your other profiles stay separate.' :
      'Give this profile a name you’ll recognize when switching roles.'}</p>
  </div>;
  const step=!filename?1:missingContact?2:3;
  const steps=[['resume','Resume'],['contact','Contact'],['direct',ready?'Review':'Approve']];
  return <div className={(owner||ownerSignIn)&&!ready?"pf-layout pf-onboarding":"pf-layout"} spellCheck={false} inert={enabling}>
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
      {canEnable&&profileName}
      {!creating && <button className="pf-danger pf-remove" onClick={()=>remove()}><Trash2 size={16}/>Delete profile</button>}
      <details className="panel pf-tools">
        <summary>Backup and privacy</summary>
        {globalThis.crypto?.subtle && <Vault key={directory.activeId} directory={directory} preview={setBackup}/>}
        <p>{fileHelp} JSON export is unencrypted.</p>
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
      {!device&&!invite&&<p className="muted">Save your default resume and answers here. Choose Apply in Jobs, then review and submit on the employer’s form. No account required.</p>}
      {!device&&!invite&&<OwnerAccess disabled={importing||loading||!!backup} keepDraft={changed||!!original||!!base&&!base.id}/>}
      {owner&&<section className="panel pf-direct pf-progress">
        <h2>{ready&&<Check size={18}/>} {ready?'Apply is on':'Apply directly from Jobs'}</h2>
        {ready ? <p>{existing?'Your approved file is ':'Your separate Apply settings use '}<b>{approvedName}</b>. {!existing&&'Changing profiles does not change those settings. '} <a href="/jobs/">Find jobs</a></p> :
          <p>{pendingTap()?'We’ll check your selected job again after setup. ':''}Save your details once. Tap <b>Apply</b> to submit supported Greenhouse and Ashby applications.</p>}
        {canEnable ? <nav aria-label="Direct application setup">
          {steps.map(([id,label],i)=>{
            const complete=[!!filename,!missingContact,approved][i];
            return <a key={id} href={'#'+id} className={complete?'pf-done':''} aria-current={step===i+1&&!complete?'step':undefined}>
              <span>{complete?<Check size={14} aria-label="Complete"/>:i+1}</span>{label}
            </a>;
          })}
        </nav> :
          <a href="/one-tap/#settings">Manage your active Auto-apply settings</a>}
      </section>}
      {backup && <div id="pf-review"><BackupReview directory={backup} restore={restoreBackup} cancel={()=>setBackup(null)}/></div>}
      {!canEnable&&profileName}
      {!creating && <>
        <section className="panel pf-resume" id="resume" tabIndex={-1}>
          <h2><FileText size={20}/> Default resume</h2>
          <p>{canEnable ? 'Choose the PDF or DOCX you want employers to see, up to 1 MB.' :
            'Jobs, Apply and Resume Studio use this profile’s default. Your saved applications keep the version you reviewed.'}</p>
          <ResumeStart onReading={onReading} saveWithProfile={staged} shared={!canEnable} key={current.id+'-'+pickerVersion} versions={current.resumes} base={base} onChange={syncResumes}
            onOriginal={canEnable||(!device&&ownerSignIn)?(file,version)=>setOriginal({file,version}):undefined}/>
          {staged ? <p role="status">File ready. {missingContact ? <a href="#contact">Add contact details</a> : <a href="#direct">Review permission</a>} and save once below.</p>
            : base && !base.id && <p className="muted">Choose Save as default to keep this resume. Saving your profile alone won’t store it.</p>}
        </section>
        {!!base?.text && <ResumeFacts text={base.text}/>}
        {!!current.resumes.length && <details className="panel pf-versions">
          <summary>Saved resumes · {current.resumes.length}</summary>
          {current.resumes.map(item=><details key={item.id}><summary>{savedResumeLabel(item,current.resumes)}{item.id===preferredResume(current.resumes)?.id && ' · Default'}</summary>
            <pre>{item.text}</pre><button className="pf-danger" onClick={()=>removeResume(item)}>Remove resume</button></details>)}
        </details>}
      </>}
      <section className="panel pf-contact" id="contact" tabIndex={-1}>
        <h2><ContactRound size={20}/> Contact details</h2>
        <p>{canEnable?'First name, last name, email and phone are required for Apply.':'Your contact details and screening answers update the Answer bank in Apply.'}</p>
        {!!suggestions.length && <details className="pf-hints">
          <summary>Review details found in your resume · {suggestions.length}</summary>
          <p>Check each suggestion before saving. Enter profile links manually if the resume only shows a label or icon.</p>
          {suggestions.some(([field])=>field==='linkedin' || field==='github') &&
            <p>AspirantsForYou adds HTTPS to visible profile addresses that omit it.</p>}
          {suggestions.map(([key,value])=><div key={key}><span><b>{labels[key]}</b>{value}{key==='name' && /\s\p{L}\.?$/u.test(value!) && <small> Your resume shows an initial. Enter your full legal name for applications.</small>}</span>
            <button onClick={()=>{
              if (!draft.bank[key] || confirm('Replace the current '+labels[key].toLowerCase()+' with the suggested value?')) update(key,value!);
            }}>{draft.bank[key] ? 'Replace' : 'Use'} {labels[key].toLowerCase()}</button></div>)}
        </details>}
        {canEnable ? <>
          <div className="columns pf-essential">{requiredContact.map(key=>field(key))}</div>
          <div className="columns pf-location">
            {field('city')}
            <label>Province<input maxLength={240} value={facts.province??''} onChange={e=>{setApproved(false);setFacts({...facts,province:e.target.value});}}/></label>
            {field('country')}
          </div>
          <details><summary>Address for employer forms</summary>
            <p>Optional. Used only on employer forms that ask for an address. It is sent with the applications you approve.</p>
            <div className="columns">{field('street')}{field('postalCode')}</div>
          </details>
          <details><summary>Profile links and full name</summary>
            <div className="columns">{['linkedin','github','portfolio','name'].map(key=>field(key))}</div>
          </details>
        </> : <>
          <div className="columns">{['name','email','tel','city','country','linkedin','github','portfolio'].map(key=>field(key))}</div>
          <details open={draft.bank.givenName || draft.bank.familyName ? true : undefined}>
            <summary>First and last name for separate form fields</summary>
            <div className="columns">{field('givenName')}{field('familyName')}</div>
          </details>
          <details><summary>Address for employer forms</summary>
            <p>Optional. Kept in this browser. The desktop extension can use it on forms that ask for an address.</p>
            <div className="columns">{field('street')}{field('province')}{field('postalCode')}</div>
          </details>
        </>}
        <p className="pf-note">Keep passwords, identification numbers and banking details out of your profile.</p>
      </section>
      <div className="pf-more">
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
      </div>
      {canEnable&&<section className="panel pf-direct" id="direct">
        <h2><ShieldCheck size={20}/> Apply from Jobs</h2>
        {filename ? <p>Send <b>{filename}</b> with your first and last name, email, phone and saved contact details.</p> :
          <p><a href="#resume">Choose the original PDF or DOCX under 1 MB</a>. Saved text alone cannot be attached.</p>}
        <p>Salary expectation · {draft.bank.salary||'Not set'} · Notice · {draft.bank.notice||'Not set'} · <a href="#preferences">Edit preferences</a></p>
        <details>
          <summary>Optional answers for employer forms</summary>
          <p>Check only what is true. An unanswered required question pauses that application.</p>
          <label>How did you hear about jobs?<input maxLength={240} value={facts.source??''} onChange={e=>{setApproved(false);setFacts({...facts,source:e.target.value});}}/></label>
          <OwnerFacts facts={facts} setFacts={next=>{setApproved(false);setFacts(next);}}/>
        </details>
        {!device&&<p>Saving with this option connects this browser to your private applications. Only use a device you control.</p>}
        {missingContact&&<p><a href="#contact">Complete your contact details</a> to enable Apply.</p>}
        <label className="check pf-consent"><input type="checkbox" disabled={importing||!filename||missingContact} checked={approved} onChange={e=>setApproved(e.target.checked)}/>
          <span>{staged?'Save this file and its text as my default in this browser.':'Keep this file here.'} After I approve a job, use my private Cloudflare service to send the selected documents and approved answers and press Submit for me.</span></label>
        <p>Saving sends no application and leaves Auto-apply off. The service deletes your file and answers after each attempt.</p>
      </section>}
      <div className="panel pf-save">
        {error && <p role="alert">{error}</p>}
        <p role="status">{notice || (canEnable && !ready ? approved?'Ready to enable. Saving sends no application.':<>Next · <a href={'#'+steps[step-1][0]}>{['Choose your resume','Complete contact details','Review permission'][step-1]}</a></> : changed ? 'Unsaved changes' : 'All fields are optional except the profile label.')}</p>
        <div className="actions">
          <button className="primary" disabled={importing || loading || !!backup || enabling} onClick={save}><Save size={16}/>{enabling?'Saving…':creating ? 'Save and use profile' : canEnable&&approved ? 'Save profile & enable Apply' : staged ? 'Save details only' : 'Save profile'}</button>
          {changed && <button onClick={()=>{if(discard()) show(directory,'Changes discarded.');}}>Cancel edits</button>}
        </div>
      </div>
    </div>
  </div>;
}
