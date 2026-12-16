import GreenhouseImport from './greenhouse-import';
import {greenhouseRequest} from './lib/greenhouse.mjs';
import {useEmployer} from './use-employer';
import {resumeWarning} from './lib/resume-warning.mjs';
import {contactSuggestions} from './lib/contact-suggestions.mjs';
import { resumeLabel, savedResumeLabel } from '../extension/resume-name.mjs';
import {directAtsUrl,resolveAtsUrl} from '../scripts/ats-url.mjs';
import {directDestination} from '../extension/direct.mjs';
import {withinPublicationWindow} from './lib/publication-window.mjs';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, ArrowUpRight, Check, ClipboardList, Download, FileText, LockKeyhole, Puzzle, X } from 'lucide-react';
import { rankExamples } from './lib/local-rank.mjs';
import { prepareApplication } from './lib/application.mjs';
import { extractResume } from './lib/documents';
import { renderApplicationDocx, renderApplicationPdf } from './lib/document-layout.mjs';
import { savedAnswers } from './answer-bank';
import { bankFields, guard, isLocalPreparation, packetFor, validatePack } from './lib/records.mjs';
import { addToQueue, readSession } from './lib/auto-session';
import { download, readLocal } from './lib/local.mjs';
import { safeHttps, isExpired } from './lib/jobs.mjs';
import { DocumentReview, MatchSummary, useAccuracyCheck, type Template } from './review';
import { scoreResume } from './lib/scoring.mjs';
import { validateApplication } from '../extension/validation.mjs';
import { partners, fixture } from '../extension/partners.mjs';
import { validatePartners, contactProfile } from '../extension/employer-target.mjs';
import { submissionPartner, submissionPack } from './lib/partner-export.mjs';
import { applicationUrlLimit, trackJob, recordReview, recordReportedOutcome, canSaveMatch, saveReviewMatch } from './lib/track-job.mjs';

export type Version = { id:string, name:string, text:string };
export type ApplicationJob = { title:string, company:string, description?:string, descriptionTruncated?:boolean, metadataOnly?:boolean, directEmployer?:boolean, source:string, applyUrl:string };
type Props = {
  job:ApplicationJob, showDirect?:()=>void, country?:string, manualEntry?:boolean,
  prepared?:{paused:boolean,dryRun?:boolean,picked?:boolean,pickedDescription?:string,pickedUntil?:number,draft:Draft|null,score:number|null,onOpen:(score:number|null,pack:ReturnType<typeof validatePack>) => string},
  versions:Version[], base:Version | null, setBase:(resume:Version | null) => void, close:() => void, tracked:boolean
};
type Draft = ReturnType<typeof prepareApplication>;
const registry = validatePartners(partners,fixture);
const docxMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const message = (error:unknown) => error instanceof Error ? error.message : 'Unable to prepare this document.';

export default function Apply({ job:originalJob, versions, base, setBase, close, tracked, prepared, showDirect, country='worldwide', manualEntry=false }:Props) {
  const handoff = useRef<HTMLDivElement>(null);
  const [manualLink,setManualLink] = useState('');
  const canAddLink = !originalJob.applyUrl && !prepared;
  const publicLink = safeHttps(manualLink.trim());
  const invalidLink = !!manualLink.trim() && (!/^https:\/\//i.test(manualLink.trim()) || !publicLink || publicLink.length>applicationUrlLimit);
  const job = canAddLink && publicLink && !invalidLink
    ? {...originalJob,applyUrl:publicLink,source:new URL(publicLink).hostname} : originalJob;
  const dialog = useRef<HTMLDialogElement>(null);
  const [input, setInput] = useState(base?.text ?? '');
  const [version, setVersion] = useState(base?.id ?? '');
  const [inputName,setInputName] = useState(base?.name ?? '');
  const [description, setDescription] = useState(prepared?.pickedDescription ?? job.description ?? '');
  const [name, setName] = useState(() => {
    const profile = readLocal('profile', {}) as Record<string,string>;
    return profile.name || [profile.givenName, profile.familyName].filter(Boolean).join(' ');
  });
  const warning = React.useMemo(() => resumeWarning(input), [input]);
  const [template,setTemplate] = useState<Template>('classic');
  const [bank] = useState(savedAnswers);
  const suggested=React.useMemo(()=>contactSuggestions(input),[input]);
  const profile={...suggested,...bank.profile};
  const inferred=Object.keys(suggested).filter(key=>!Object.hasOwn(bank.profile,key));
  const [manual,setManual]=useState(false);
  const [include,setInclude] = useState(false);
  const [reviewId, setReviewId] = useState(()=>crypto.randomUUID());
  const [baseId,setBaseId] = useState('');
  const [generating,setGenerating] = useState(false);
  useEffect(()=>{
    let active=true;
    setBaseId('');
    if(input) crypto.subtle.digest('SHA-256',new TextEncoder().encode(input)).then(bytes=>{
      if(active) setBaseId(Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join(''));
    }).catch(()=>{if(active) setError('Could not check the resume version. Try again in a secure browser.');});
    return ()=>{active=false;};
  },[input]);
  const [draft, setDraft] = useState<Draft | null>(prepared?.draft ?? null);
  const ranking = useRef<AbortController | null>(null);
  const [rankingStatus,setRankingStatus] = useState('');
  const [ranked,setRanked] = useState(false);
  const accuracy=useAccuracyCheck(template);
  const {approved}=accuracy;
  const [transfer, setTransfer] = useState<{ packet:string, expires:number } | null>(null);
  useEffect(() => {
    if (!transfer) return;
    if (prepared?.paused) {setTransfer(null);return;}
    const expire = () => { if (Date.now() >= transfer.expires) setTransfer(null); };
    const timer = setTimeout(expire, Math.max(0,transfer.expires - Date.now()));
    document.addEventListener('visibilitychange', expire);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', expire); };
  }, [transfer,prepared?.paused]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [inTracker, setInTracker] = useState(tracked);
  const [trackMessage, setTrackMessage] = useState('');
  const [readingJob,setReadingJob] = useState(false);
  const [queuedNotice,setQueuedNotice]=useState('');
  const [importedJob,setImportedJob] = useState<{text:string,validUntil:number|null}|null>(null);
  const [opened,setOpened] = useState(false);
  const [submissionFile,setSubmissionFile] = useState('');
  const [outcome,setOutcome] = useState('reviewing');
  const [reviewSaved,setReviewSaved] = useState(false);
  const [reported,setReported] = useState(false);
  const [report,setReport] = useState<ReturnType<typeof scoreResume> | null>(() =>
    prepared?.draft ? scoreResume(input, description, job.title) : null);
  function currentScore() {
    if (!draft) return null;
    if (report) return report.score;
    const latest = scoreResume(draft.resumeText,description,job.title);
    setReport(latest);
    return latest.score;
  }
  const savedVersion = versions.find(v => v.id === version);
  const resumeName = inputName || savedVersion?.name || '';
  const displayedName = savedVersion ? savedResumeLabel(savedVersion,versions) : resumeLabel(resumeName,'Pasted text');
  const sourceUrl = safeHttps(job.applyUrl);
  const partner = submissionPartner(registry,job,prepared);
  let contact;
  if (partner && include) {
    try { contact = contactProfile(profile); } catch { /* Show missing details next to the export. */ }
  }
  // The source link is retained for attribution and record identity. It
  // never authorizes a form navigation, an extension write or a queue pick.
  const typed = manualEntry || canAddLink;
  const destination = typed ? directAtsUrl(sourceUrl) : resolveAtsUrl(job);
  const route = directDestination(destination);
  const portal = route?.provider || '';
  const canImport = !!route;
  const host = destination ? new URL(destination).hostname : partner && sourceUrl ? new URL(sourceUrl).hostname : '';
  const applyLabel = route?.form ? 'Apply on '+portal : 'Open '+portal+' posting';
  const employer=useEmployer({...job,directEmployer:!!route && !prepared?.paused && (typed || !!job.directEmployer)},
    !draft && !generating && !busy && !readingJob && !opened && !description.trim() ? acceptDescription : null);
  const canLookup = (!prepared || prepared.picked && !prepared.paused) && !!destination && !!greenhouseRequest(job);
  const lookup = canLookup && !description.trim() && !draft && !generating && !opened;
  function postingExpired() {
    return isExpired(job) || employer.expired() ||
      !!(prepared?.pickedUntil && prepared.pickedUntil<=Date.now()) ||
      !!(destination && !typed && !withinPublicationWindow(job)) || !!(importedJob?.validUntil && importedJob.validUntil<=Date.now());
  }
  const connected=!!employer.target?.form && !manual;
  const waiting=['waiting','reading'].includes(employer.phase);
  function acceptDescription(text:string) {
    setDescription(text);
    if (input.trim()) void generate(input,version,inputName,text);
  }
  const canLaunch = !postingExpired() && !prepared?.paused && !invalidLink && (!job.applyUrl || !!sourceUrl);
  useEffect(()=>{
    if (opened) handoff.current?.focus({preventScroll:false});
  },[opened]);
  function track() {
    const state = draft ? 'Ready for review' : 'Preparing application';
    const match = currentScore();
    const outcome = trackJob(job, state, resumeName, match !== null ? String(match) : '');
    setInTracker(outcome !== 'error');
    setTrackMessage(outcome === 'error' ? sourceUrl.length > applicationUrlLimit
      ? 'This link is too long for the tracker. Use a job link up to 2,048 characters or leave it blank.'
      : 'Could not save this job. Check your browser storage and job link.'
      : outcome === 'exists' ? 'This job is already in your tracker.' : 'Added to your tracker as “' + state + '”.');
  }
  async function generate(text:string, id:string, fileName=inputName, posting=description) {
    setGenerating(true);setInclude(false);revokeApproval(); setRanked(false); setRankingStatus('');
    try {
      await new Promise<void>(resolve=>requestAnimationFrame(()=>window.setTimeout(resolve,0)));
      if(!dialog.current?.open) return;
      if (!posting.trim()) throw new Error('Paste the job description so the draft can reflect the role.');
      const result = prepareApplication({ resume:text, description:posting, title:job.title, company:job.company, name });
      setDraft(result); setDirty(false);
      setReport(scoreResume(text, posting, job.title));
      setBase({id, name:versions.find(v => v.id === id)?.name ?? fileName, text});
      if (dialog.current) dialog.current.scrollTop = 0;
    } catch (cause) { setError(message(cause)); } finally {setGenerating(false);}
  }
  useEffect(() => {
    const element = dialog.current!;
    const trigger=document.activeElement;
    element.showModal();
    if (!prepared?.draft && base?.text && description.trim()) generate(base.text, base.id);
    return () => { ranking.current?.abort(); element.close();
      if(trigger instanceof HTMLElement) requestAnimationFrame(()=>{
        if(trigger.isConnected && !document.querySelector('dialog[open]')) trigger.focus({preventScroll:true});
      }); };
  }, []);
  async function chooseEvidence() {
    if (!draft || dirty || busy || ranking.current) return;
    const controller = new AbortController();
    ranking.current = controller;
    setBusy(true); revokeApproval(); setRankingStatus('Choosing work examples on this device…');
    try {
      const order = ranked ? undefined : await rankExamples(draft.candidates,description,controller.signal);
      if (controller.signal.aborted) return;
      const next = prepareApplication({resume:input,description,title:job.title,company:job.company,name},order);
      const unchanged = next.letterText === draft.letterText && next.resumeText === draft.resumeText;
      setDraft(next); setRanked(!ranked);
      setReport(scoreResume(input,description,job.title));
      setRankingStatus(ranked ? 'Standard drafts restored.' : unchanged
        ? 'The on-device model chose the same examples. Your drafts are unchanged.'
        : 'On-device AI selected the work examples. Check the revised summary and letter.');
    } catch {
      if (!controller.signal.aborted) setRankingStatus('On-device AI is unavailable or could not choose examples. Your standard drafts are unchanged.');
    } finally {
      ranking.current = null; setBusy(false);
    }
  }
  function revokeApproval(reason?:'template') {
    accuracy.revoke(reason);
    setReviewId(crypto.randomUUID()); setTransfer(null); setStatus(''); setError('');
  }
  function confirmDiscard() {
    return !dirty || window.confirm('Discard edits to these two drafts? Download them first to keep a copy.');
  }
  function exit() { if (opened || confirmDiscard()) close(); }
  async function importFile(file?:File) {
    if (!file) return;
    setBusy(true); setError('');
    try {
      const text = await extractResume(file);
      if (!dialog.current?.open) return;
      setInput(text); setVersion(''); setInputName(resumeLabel(file.name));
      if (description.trim()) generate(text,'',resumeLabel(file.name));
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }
  function revise(change:Partial<Draft>) {
    if (!draft) return;
    setDraft({ ...draft, ...change }); revokeApproval(); setDirty(true); setRankingStatus('');
    if (change.resumeText !== undefined) setReport(null);
  }
  function pack() {
    if (!approved || !draft || !baseId) throw new Error('Review both documents before continuing.');
    return validatePack({
      jobId:reviewId,title:job.title,company:job.company,sourceUrl,template,baseId,at:new Date().toISOString(),
      resumeText:draft.resumeText.trim(),letterText:draft.letterText.trim(),
      resumeVersion:(resumeName || 'Pasted resume').slice(0,220)+' · '+baseId.slice(0,8),
      profile:include ? profile : {},answers:include ? bank.answers : []
    });
  }
  async function copy(value:string) {
    try {await navigator.clipboard.writeText(value);setStatus('Copied. Clear the clipboard when finished.');setError('');}
    catch {setError('Clipboard unavailable. Select the text and use Copy on your device.');}
  }
  function launch(button?:HTMLButtonElement | 'export') {
    if (!approved || opened || busy || !draft || !canLaunch || postingExpired()) return;
    try {
      const records = readLocal('tracker',[]) as any[];
      // Storing an offline draft discloses nothing to a portal and should
      // remain possible while an interview or a daily cap pauses handoffs.
      if (destination || button==='export' || prepared) {
        const settings=readSession()?.filters;
        const {reason}=guard(records,settings,new Date(),settings ? job.company : '');
        if(reason) throw new Error(reason);
        const previous=records.find(record=>record.pack?.baseId && !isLocalPreparation(record) &&
          record.company.trim().toLowerCase()===job.company.trim().toLowerCase());
        if(previous && previous.pack.baseId!==baseId) throw new Error('A different base resume is on file for this company. Use the same version or review that record in Tracker first.');
      }
      const snapshot = button === 'export' ? submissionPack(registry,job,prepared,pack()) : pack();
      const score = currentScore();
      if(prepared){
        const problem=prepared.onOpen(score,snapshot);
        if(problem) throw new Error(problem);
      } else {
        const result=recordReview(job,resumeName,score,snapshot);
        if(result!=='added') throw new Error(result==='exists'?'Already tracked. Check the existing record before applying again.':'Unable to save this record. Check storage or use a shorter link.');
      }
      setOpened(true); setInTracker(true); setError('');
      if (button === 'export') {
        // The download comes after the same guarded Tracker write used by
        // manual launch. No employer tab, website request or bridge message.
        const file = JSON.stringify(packetFor(snapshot));
        setSubmissionFile(file); setTransfer(null); setStatus('');
        download('careerkit-review-'+reviewId+'.json',file,'application/json');
        return;
      }
      if (!destination || !route || directAtsUrl(route.destination)!==destination) return;
      if (button && connected) {
        employer.start(button,'prepare',packetFor(snapshot));
        return;
      }
      const a=document.createElement('a');
      a.href=destination; a.target='_blank'; a.rel='noopener noreferrer'; a.click();
    } catch(cause){
      setError(message(cause));
      requestAnimationFrame(()=>dialog.current?.querySelector<HTMLElement>('.launch-error')?.focus());
    }
  }
  async function save(kind:'resume'|'letter'|'application'|'transfer',format='docx') {
    if (!approved || !draft || busy || invalidLink) return;
    setBusy(true); setError(''); setStatus('');
    const filename = job.title.toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,55).replace(/^-|-$/g,'') || 'application';
    try {
      if (kind === 'application' || kind === 'transfer') {
        if (!route?.form || prepared?.paused || postingExpired()) throw new Error('Only a current direct employer form can receive an application.');
        const packet = packetFor(pack());
        validateApplication(packet);
        if (kind === 'transfer') {
          if (location.origin === import.meta.env.CAREERKIT_SITE) setTransfer({ packet:JSON.stringify(packet), expires:Date.now()+60_000 });
          return;
        }
        download(filename + '-careerkit.json',JSON.stringify(packet),'application/json');
        setStatus('On the permitted employer form, open CareerKit and import this JSON. Review each field before filling. Keep the file private.');
      } else {
        const render = format==='pdf' ? renderApplicationPdf : renderApplicationDocx;
        const blob = await render(kind === 'resume' ? draft.resumeText : draft.letterText,kind,template);
        download(filename + '-' + (kind === 'resume' ? 'resume' : 'cover-letter') + '.'+format,blob,format==='pdf'?'application/pdf':docxMime);
      }
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }
  return <dialog ref={dialog} className="apply-sheet" spellCheck={false} aria-labelledby="apply-title" onCancel={event => {event.preventDefault(); exit();}}>
    <div className="sheet-head">
      <div><span className="eyebrow"><LockKeyhole size={14}/> {draft ? 'Review application' : 'Prepare application'}</span>
        <h2 id="apply-title">{job.title}</h2><strong>{job.company}</strong></div>
      <button className="icon" aria-label="Close application" onClick={exit}><X size={19}/></button>
    </div>
    {!prepared?.paused && sourceUrl && !destination && !partner && <p className="board-notice"><strong>External listing — no direct apply</strong>
      Prepare your documents and save a copy in Tracker. CareerKit could not verify a direct employer form for this listing.
      {showDirect && !opened && <button type="button" disabled={busy||generating} onClick={()=>{
        if (confirmDiscard()) showDirect();
      }}>Show direct jobs instead <ArrowRight size={15}/></button>}</p>}
    {!prepared?.paused && portal && !lookup && <p className="board-notice"><strong>{portal} · Prepare only</strong>{host} · Review the form and submit there.
      {portal==='Workday' && <> Use your browser’s password manager to create an account or sign in. Enter any code on Workday yourself, then continue on that tab. CareerKit cannot access your email or credentials.</>}</p>}
    {prepared?.dryRun && <p role="status" className="notice">Dry run · Review your drafts locally. Employer links, extension transfer and Tracker handoff are disabled.</p>}
    {employer.notice && <p role="alert" className="notice">{employer.notice}</p>}
    {(employer.phase==='received' || importedJob && importedJob.text===description) && <p className="job-imported"><Check size={16}/> Job description imported from {portal} · Check the requirements before continuing.</p>}
    {tracked && !prepared && <p role="status" className="notice">This job is already in your tracker. Check its status before applying again.</p>}
    {warning && <p role="status" className="notice">{warning}</p>}
    {generating ? <p role="status" className="notice">Checking requirements, ranking your evidence and drafting both documents on this device…</p> : !draft ? <>
      {!job.metadataOnly && <p>Use your resume to draft a single-column resume and cover letter for this job.</p>}
      {lookup && !waiting && <GreenhouseImport job={job} ready={!!input.trim()} disabled={busy}
        reading={readingJob} setReading={setReadingJob} receive={(text,validUntil)=>{
          setImportedJob({text,validUntil});setError('');acceptDescription(text);
        }}/>}
      <fieldset disabled={busy||readingJob}>
        {job.metadataOnly && <div className="employer-description">
          {employer.target && !isExpired(job) && !employer.expired() && !description.trim() && <div className="connected-import">
            <strong>{input.trim() ? 'Resume ready · '+displayedName : 'Get the job description'}</strong>
            {waiting ? <>
              <p role="status">In the {portal} tab, open CareerKit from the Chrome toolbar and choose <strong>Read job &amp; return to CareerKit</strong>. This request lasts ten minutes.</p>
              <button onClick={employer.cancel}>Cancel import</button>
            </> : <>
              <p>Open the public posting and approve a one-time read in the extension. {input.trim() ? 'CareerKit will return here with your match estimate and both drafts.' : 'Then choose your resume to prepare both drafts.'} Your resume stays here.</p>
              <button className="primary" id="careerkit-read-job" onClick={event=>employer.start(event.currentTarget,'read')}>Get job from {portal} <ArrowUpRight size={16}/></button>
            </>}
          </div>}
          {route && !prepared?.paused && !postingExpired() && <a className={employer.target||lookup?'manual-posting':'primary'} href={route.link} target="_blank" rel="noopener noreferrer">
            Open job on {portal || host} <ArrowUpRight size={17}/></a>}
          {!employer.target && !canLookup && !description.trim() && <p>{input.trim()?'Resume ready. Paste the employer’s description to generate your match estimate, resume and letter.':'Paste the employer’s description here, then choose a resume to prepare both documents.'}{!prepared?.paused && ' You can also apply directly on that page.'}</p>}
          {!prepared?.paused && canImport && !employer.target && <details><summary>Use the desktop extension instead</summary>
            <p>Install the <a href="/help/#extension" target="_blank" rel="noopener noreferrer">desktop Chrome extension</a> and reload Jobs before adding a resume. On a supported posting, use <strong>Get job from {portal}</strong> and approve a one-time read to bring the description back here. You can also open the extension on the posting and select <strong>Import this job</strong>.</p>
          </details>}
          <label>{lookup?'Or paste the description instead':'Employer’s job description'}<textarea id="employer-description" rows={employer.target||lookup?3:5} onPaste={event=>{
            if (!input.trim() || description || busy || generating) return;
            const text=event.clipboardData.getData('text/plain');
            if (!text.trim() || text.length>100000) return;
            event.preventDefault();employer.cancel();acceptDescription(text);
          }} maxLength={100000} value={description}
            placeholder="Paste the responsibilities and requirements here" onChange={e=>{if(waiting)employer.cancel();setDescription(e.target.value);}}/></label>
        </div>}
        {!!versions.length && <label>Saved resume<select value={version} onChange={e => {
          const selected = versions.find(v => v.id === e.target.value);
          setInput(selected?.text ?? ''); setVersion(e.target.value); setInputName(selected?.name ?? '');
          if (selected && description.trim()) generate(selected.text, selected.id);
        }}><option value="">Choose a saved version</option>{versions.map(v => <option key={v.id} value={v.id}>{savedResumeLabel(v,versions)}</option>)}</select></label>}
        <label className="file-pick"><FileText size={17}/> Import your resume <small>PDF, DOCX or TXT · up to 5 MB</small>
          <input type="file" accept=".pdf,.docx,.txt" onChange={e => { void importFile(e.target.files?.[0]); e.target.value=''; }}/></label>
        {error && <p role="alert">{error} Try pasting the text below.</p>}
        <label>Standard resume<textarea placeholder="Or paste your resume here" rows={5} maxLength={100000} value={input} onChange={e => { setVersion(''); setInputName(''); setInput(e.target.value); }}/></label>
        <label>Sign the cover letter as (optional)<input value={name} maxLength={240} onChange={e => setName(e.target.value)}/></label>
        {!job.metadataOnly && <details open={!job.description || job.descriptionTruncated}><summary>Job description {job.descriptionTruncated && '· excerpt only'}</summary>
          <label>Replace with the full description if needed<textarea rows={6} maxLength={100000} value={description} onChange={e => setDescription(e.target.value)}/></label></details>}
        <p className="muted">Your resume stays on this device. Reload to clear any unsaved text.</p>
        <button className="primary" disabled={!input.trim() || !description.trim()} onClick={() => generate(input,version)}>Prepare both documents</button>
        {base && <button onClick={() => {setBase(null); setInput(''); setVersion(''); setInputName('');}}>Forget session resume</button>}
      </fieldset>
    </> : <>
      <div className="pack-path" aria-label="Application progress">
        <span><Check size={14}/> Drafts prepared</span>
        <span aria-current={!approved?'step':undefined}>{approved && <Check size={14}/>} Review</span>
        <span aria-current={approved&&!opened?'step':undefined}>{opened && <Check size={14}/>} {destination?'Apply':'Save documents'}</span>
        {destination && <span aria-current={opened?'step':undefined}>{reported?'Outcome recorded':'Confirmation'}</span>}
      </div>
      <div className="actions">
        {!prepared?.draft && <button disabled={busy||opened} onClick={() => { if (confirmDiscard()) {setDraft(null);setTransfer(null);setDirty(false);setStatus('');setError('');} }}>Change resume or job description</button>}
        <button disabled={busy} onClick={() => setReport(scoreResume(draft.resumeText, description, job.title))}>Recalculate match</button>
      </div>
      {country && !typed && !prepared && !opened && !!destination && originalJob.metadataOnly && description.trim() && <details className="panel">
        <summary>Use this description in Autopilot</summary>
        <p>Check that the text belongs to this posting and contains no private information. The queue keeps this description in this tab for up to 24 hours. Remove the job, clear the queue or close the tab to discard it.</p>
        <button disabled={busy || postingExpired()} onClick={()=>{
          const deadline=Math.min(importedJob?.validUntil ?? Infinity, employer.deadline ?? Infinity);
          const result=addToQueue(originalJob,country,description,Number.isFinite(deadline) ? deadline : undefined);
          setQueuedNotice(result.message);
        }}>Add reviewed description to queue</button>
        {queuedNotice && <p role="status">{queuedNotice} <a href="/autopilot/">Review queue</a></p>}
      </details>}
      <MatchSummary report={report} excerpt={!!job.descriptionTruncated && description === job.description}/>
      {draft.candidates.length >= 2 && !dirty && <details className="local-rank">
        <summary>Optional on-device AI · Choose work examples</summary>
        <p>Let Chrome’s built-in English model pick two examples from your resume for the summary and letter. It reads only the matching examples and a posting excerpt on this device. No downloads or cloud processing.</p>
        <button disabled={busy||opened} onClick={()=>void chooseEvidence()}>{ranked ? 'Restore standard drafts' : 'Use on-device AI'}</button>
        {rankingStatus && <p role="status">{rankingStatus}</p>}
      </details>}
      <DocumentReview original={input} name={displayedName} draft={draft} edited={dirty} template={template}
        reconfirm={accuracy.reconfirm} onTemplate={t=>{
          if (t===template || opened || busy) return;
          setTemplate(t);
          revokeApproval('template');
        }}/>
      <div className="columns">
        <label>Tailored resume<textarea readOnly={busy || opened} rows={14} maxLength={100000} value={draft.resumeText} onChange={e => revise({ resumeText:e.target.value })}/></label>
        <label>Cover letter<textarea readOnly={busy || opened} rows={14} maxLength={12000} value={draft.letterText} onChange={e => revise({ letterText:e.target.value })}/></label>
      </div>
      <div className="actions">
        <button onClick={()=>void copy(draft.resumeText)}>Copy resume</button>
        <button onClick={()=>void copy(draft.letterText)}>Copy letter</button>
        <small>Letter · {draft.letterText.trim().split(/\s+/).filter(Boolean).length} words</small>
      </div>
      <details className="answer-review"><summary>Review answers · {include?'Included':'Private'}</summary>
        {bank.error && <p role="alert">{bank.error}</p>}
        {!!inferred.length && <p>From your resume · {inferred.map(key=>bankFields[key]).join(', ')}. Check these suggestions before including them. Saved answers take priority.</p>}
        {Object.keys(profile).length || bank.answers.length ? <>
          <p>Include these answers in the local record and extension transfer for this job only. Confirm the exact fields in the extension before filling.</p>
          {[...Object.entries(profile).map(([key,value])=>({question:bankFields[key],value:String(value)})),...bank.answers].map(({question,value},i)=>
            <div key={i} className="answer-line"><div><b>{question}</b>{value}</div><button onClick={()=>void copy(value)}>Copy</button></div>)}
          <button aria-pressed={include} disabled={busy||opened} onClick={()=>{setInclude(!include);revokeApproval();}}>{include?'Remove answers from pack':'Include reviewed answers'}</button>
        </> : <p>Save optional contact details and screening answers in Apply → Answer bank for your next application.</p>}
        {!!bank.manual.length && <><p>Canada · Check your eligibility for this job. These answers stay out of the extension and tracker pack.</p>
          {bank.manual.map(({question,value})=><div className="answer-line" key={question}><div><b>{question}</b>{value}</div><button onClick={()=>void copy(value)}>Copy manually</button></div>)}</>}
      </details>
      <div className="review-consent">
        {canAddLink && !opened && <>
          <label>Public job link (optional)
            <input type="url" autoComplete="off" placeholder="https://" value={manualLink} disabled={busy}
              aria-invalid={invalidLink} onChange={e=>{setManualLink(e.target.value);revokeApproval();}}/>
          </label>
          {invalidLink && <p role="alert">Use a public HTTPS job link up to 2,048 characters without credentials or a custom port.</p>}
          {!sourceUrl && <p>Paste a supported employer posting URL to open its form after review, or save the documents here.</p>}
        </>}
        {!opened && employer.target?.form && <div className="apply-method">
          <button aria-pressed={!manual} onClick={()=>{setManual(false);revokeApproval();}}>With extension</button>
          <button aria-pressed={manual} onClick={()=>{setManual(true);revokeApproval();}}>Manual</button>
        </div>}
        {!opened && !prepared?.paused && destination && (connected ? <p id="apply-instructions">
          <strong>Continue with CareerKit</strong> saves this review in Tracker, replaces the extension’s session drafts with these documents{include?' and included answers':''}, keeps the posting link and opens {portal}. Use the toolbar to approve fields and attachments. You submit on the employer’s form.
        </p> : <p id="apply-instructions">
          Download your files below. <strong>{applyLabel}</strong> saves your drafts in Tracker and opens {host}.
          Upload only the reviewed files and submit there.
        </p>)}
        {accuracy.reminder}
        <label className="check"><input {...accuracy.inputProps} type="checkbox" checked={approved}
          disabled={busy || opened || invalidLink || !baseId || !draft.resumeText.trim() || !draft.letterText.trim()}
          onChange={e => e.target.checked ? accuracy.confirm() : revokeApproval()}/> I reviewed both documents and confirm they are accurate.</label>
      </div>
      <div className="actions file-downloads">
        <button disabled={busy || !approved} onClick={() => void save('resume')}><Download size={15}/> Resume DOCX</button>
        <button disabled={busy || !approved} onClick={() => void save('letter')}><Download size={15}/> Cover letter DOCX</button>
        <button disabled={busy || !approved} onClick={()=>void save('resume','pdf')}><Download size={15}/> Resume PDF</button>
        <button disabled={busy || !approved} onClick={()=>void save('letter','pdf')}><Download size={15}/> Cover letter PDF</button>
      </div>
      {partner && !opened && <section className="notice">
        <strong>Automatic submission with desktop Chrome</strong>
        <p>{job.company} · {host} · Employer approval expires <time dateTime={partner.expires}>{new Date(partner.expires).toLocaleString()}</time>.</p>
        <p>Save a private JSON file with this job, both documents and the contact details below. Screening answers stay out of this file. You decide whether to send it in the extension.</p>
        {!include ? <p>Open <strong>Review answers</strong>, check your contact details and select <strong>Include reviewed answers</strong>.</p>
          : contact ? <p>{contact.name} · {contact.email}{contact.tel && ' · '+contact.tel}</p>
          : <p>Check your name, email and optional phone number in Profile, then reopen this job.</p>}
        <button disabled={!approved || busy || !canLaunch || !contact} onClick={()=>launch('export')}>
          <Download size={15}/> Save in Tracker and export for automatic submission
        </button>
      </section>}
      {route?.form && !connected && !prepared?.paused && !submissionFile && <details className="form-help" onToggle={e=>{if (!e.currentTarget.open) setTransfer(null);}}>
        <summary>Desktop extension · Optional</summary>
        <p>On a phone, download your documents and upload them on the application page. No extension is needed.</p>
        <p>On desktop Chrome, use the <a href="/help/#extension" target="_blank" rel="noopener noreferrer">extension</a> to import your reviewed application on this tab.
          Keep the posting link for matching receipts. {portal==='Workday' ? 'Complete Workday sign-in and application fields manually.' : 'Then open the job, select Apply there and use the extension on permitted forms to review fields and attachments before filling.'}</p>
        <div className="actions">
          {location.origin === import.meta.env.CAREERKIT_SITE && <button disabled={busy || !approved} onClick={() => void save('transfer')}><Puzzle size={15}/> Share with extension</button>}
          <button disabled={busy || !approved} onClick={() => void save('application')}><Puzzle size={15}/> Export for extension</button>
        </div>
      </details>}
      {transfer && approved && <div className="notice">
        <div className="share-summary"><strong>{job.title} · {job.company}</strong>
          <span>Sharing ends at <time dateTime={new Date(transfer.expires).toISOString()}>{new Date(transfer.expires).toLocaleTimeString()}</time></span>
        </div>
        <div hidden inert aria-hidden="true"><textarea hidden readOnly autoComplete="off" aria-hidden="true" id="careerkit-approved-application" data-expires={transfer.expires} value={transfer.packet}/></div>
        <p role="status">For the next minute, open the extension on this tab and choose <strong>Import from CareerKit</strong>. Check the job details and confirm to keep a copy in the extension session.</p>
        <button onClick={() => setTransfer(null)}>End sharing</button>
      </div>}
      {!destination && sourceUrl && !reported && !prepared?.paused && <details className="form-help">
        <summary>Can’t reach the application form?</summary>
        <p>Look for the same job on {job.company}’s careers page. Check the title and location before applying.</p>
        <button onClick={()=>void copy(job.title+' · '+job.company)}>Copy title and company</button>
      </details>}
    </>}
    {busy && !ranking.current && <p role="status">Processing on this device…</p>}
    {draft && error && <div className="launch-error" role="alert" tabIndex={-1}>{error} <a href="/application-tracker/" target="_blank" rel="noopener noreferrer">Check Tracker <ArrowUpRight size={15}/></a></div>}
    {status && <p role="status">{status}</p>}
    {prepared?.paused && !prepared.dryRun && !opened && <p role="status">Checks are paused. You can still review, copy and download these drafts. Resume the queue to recheck availability before sharing.</p>}
    {draft && opened && <div className="auto-handoff" ref={handoff} tabIndex={-1}>
        <strong>Saved in Tracker</strong>
        {submissionFile ? <>
          <p role="status">Nothing has been sent. In the CareerKit extension, open <strong>Options → Automatic submission</strong>. Select your private JSON file, check the documents and destination, then authorize the batch.</p>
          <p>After the run, choose <strong>Export application outcomes</strong> in the extension. In Applications, use <strong>Import extension outcomes</strong> to update Tracker. Check any unverified result before applying again.</p>
          <button onClick={()=>download('careerkit-review-'+reviewId+'.json',submissionFile,'application/json')}>Download the same review again</button>
        </> : !destination ? <p role="status">Documents saved for review. No website was opened or application sent.</p> : !reported && (employer.phase==='sent' ? <p role="status">Your documents are in the extension. On the {portal} form, open CareerKit, allow this tab on a permitted form, then review fields and attachments. Check the completed application before submitting.</p>
          : employer.phase==='sending'? <p role="status">Opening your form…</p>
          : <p>Finish the application on the employer’s site. Return here to record the result.</p>)}
        {!submissionFile && destination && !reported && !postingExpired() && <a href={destination} target="_blank" rel="noopener noreferrer">Reopen posting <ArrowUpRight size={15}/></a>}
        <a className="tracked" href="/application-tracker/">In Tracker · Update status</a>
        {!submissionFile && !!destination && !reported && <div className="actions">
          <label>What happened on the employer site?
            <select value={outcome} onChange={e => setOutcome(e.target.value)}>
              <option value="reviewing">Still reviewing</option>
              <option value="confirmed">I saw confirmation from the employer</option>
              <option value="unverified">I submitted but cannot verify receipt</option>
            </select>
          </label>
          <button disabled={reviewSaved && outcome==="reviewing"} onClick={() => {
            if (!recordReportedOutcome(sourceUrl,outcome,reviewId)) {setError('Check Tracker. This record has changed or cannot be saved.');return;}
            if (outcome==='reviewing') setReviewSaved(true);
            else setReported(true);
            setError('');
          }}>Save outcome</button>
        </div>}
        {reviewSaved && !reported && outcome==='reviewing' && <p role="status">Saved as Ready for review in Tracker. No submission recorded. You can update the outcome later.</p>}
        {reported && <p role="status">You recorded this application as {outcome === 'confirmed' ? 'Applied' : 'Submission unverified'}.</p>}
        <button onClick={exit}>{prepared ? 'Back to queue' : 'Done'}</button>
    </div>}
    {!opened && <div className="sheet-foot">
      {!prepared && !inTracker && <button disabled={busy || invalidLink} onClick={track}><ClipboardList size={15}/> Track application</button>}
      {!prepared && draft && inTracker && report?.score != null && canSaveMatch(job,resumeName) &&
        <button disabled={busy} onClick={()=>{
          setTrackMessage(saveReviewMatch(job,resumeName,report.score)
            ? 'Saved the match and resume name. Tracker status is unchanged.'
            : 'Check Tracker. The record changed or could not be saved.');
        }}>Save match to Tracker</button>}
      {trackMessage && <p role="status" className="muted">{trackMessage}</p>}
      {!draft && !sourceUrl && <p className="muted">Upload the reviewed documents on the employer’s site.</p>}
      {!prepared && route && !postingExpired() && <a href={route.link} target="_blank" rel="noopener noreferrer">View on {portal || job.source} <ArrowUpRight size={16}/></a>}
    </div>}
    {draft && !opened && !prepared?.paused && <div className="apply-dock">
      {postingExpired() ? <span role="status">This job has expired.</span>
        : !approved ? <button className="review-first" onClick={accuracy.goToCheck}>Review first <ArrowDown size={15}/></button>
        : <span className="ready-note">{connected?'Review fields in the Chrome toolbar.':destination ? 'Opens a new tab. You submit on the employer’s site.' : 'Save a copy in Tracker on this device.'}</span>}
      <button id={connected?'careerkit-send-job':undefined} className="primary" disabled={!approved || busy || !canLaunch}
        onClick={event=>launch(connected ? event.currentTarget : undefined)}
        aria-describedby={destination?'apply-instructions':undefined}>
        {destination ? <>{connected?'Continue with CareerKit':applyLabel} <ArrowUpRight size={17}/></> : 'Save reviewed pack'}
      </button>
    </div>}
  </dialog>;
}
