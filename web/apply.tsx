import SingleDelivery,{type SingleDraft} from './single-delivery';
import {applicantSnapshot,canStart,singleTarget} from './lib/single-delivery.mjs';
import {TailoringChoice,type Tailoring} from './tailoring-choice';
import {candidatePrompts,withMissingQuestions} from './lib/candidate-form.mjs';
import {Brand} from './brand';
import {ApplicationSteps, HandoffPreview, useExtensionResult, useHandoffStatus, type Step} from './apply-steps';
import {confirmSharedUpload,ResumeDrop,ResumeSave} from './resume-start';
import {activeProfileId} from './lib/resume-choice.mjs';
import {paySignal,publishedPay} from './lib/decision.mjs';
import {readJobPreferences} from './lib/job-preferences.mjs';
import GreenhouseImport from './greenhouse-import';
import CandidateForm, {type PublicQuestion} from './candidate-form';
import EmployerForm, {type FormReview} from './employer-form';
import {formTarget} from './lib/employer-prefill.mjs';
import {greenhouseRequest} from './lib/greenhouse.mjs';
import {bridgeStatus,useEmployer} from './use-employer';
import {resumeWarning} from './lib/resume-warning.mjs';
import {contactSuggestions} from './lib/contact-suggestions.mjs';
import { resumeLabel, savedResumeLabel } from '../extension/resume-name.mjs';
import {directAtsUrl,pastedAtsLink,resolveAtsUrl} from '../scripts/ats-url.mjs';
import {directDestination} from '../extension/direct.mjs';
import {boardName} from './lib/listing-display.mjs';
import {employerPath,listingPath} from './lib/employer-path.mjs';
import {withinPublicationWindow} from './lib/publication-window.mjs';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, ArrowUpRight, Check, ClipboardList, Download, LockKeyhole, Puzzle, X } from 'lucide-react';
import { rankExamples } from './lib/local-rank.mjs';
import { prepareApplication, prepareRoleDraft, letterDate } from './lib/application.mjs';
import { extractResume } from './lib/documents';
import { renderApplicationDocx, renderApplicationPdf } from './lib/document-layout.mjs';
import { savedAnswers } from './answer-bank';
import {checkHandoff} from './lib/handoff.mjs';
import { bankFields, packetFor, validatePack } from './lib/records.mjs';
import { addToQueue, readSession, reviewedDescription } from './lib/auto-session';
import { download, readLocal } from './lib/local.mjs';
import { safeHttps, isExpired } from './lib/jobs.mjs';
import LikelyQuestions from './likely-questions';
import { DocumentReview, MatchSummary, useAccuracyCheck, type Template } from './review';
import { reviewMatch } from './lib/scoring.mjs';
import { validateApplication } from '../extension/validation.mjs';
import { partners, fixture } from '../extension/partners.mjs';
import { validatePartners, contactProfile } from '../extension/employer-target.mjs';
import { submissionPartner, submissionPack } from './lib/partner-export.mjs';
import { applicationUrlLimit, appliedBefore, isTracked, trackJob, recordReview, recordReportedOutcome, canSaveMatch, saveReviewMatch, compareSavedMatch } from './lib/track-job.mjs';

export type Version = { id:string, name:string, text:string, updatedAt?:number };
export type ApplicationJob = { title:string, company:string, description?:string, descriptionTruncated?:boolean, metadataOnly?:boolean, directEmployer?:boolean, source:string, applyUrl:string };
type Props = {
  job:ApplicationJob, showDirect?:()=>void, country?:string, manualEntry?:boolean,
  prepared?:{paused:boolean,dryRun?:boolean,picked?:boolean,pickedDescription?:string,pickedUntil?:number,
    onCapture?:(text:string,deadline:number|null)=>{ok:boolean,message:string},draft:Draft|null,score:number|null,onOpen:(score:number|null,pack:ReturnType<typeof validatePack>) => string},
  versions:Version[], setVersions?:(versions:Version[])=>void, base:Version | null, setBase:(resume:Version | null) => void, close:() => void, tracked:boolean
};
type Draft = ReturnType<typeof prepareApplication>;
const registry = validatePartners(partners,fixture);
const docxMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const message = (error:unknown) => error instanceof Error ? error.message : 'Unable to prepare this document.';

// An existing review can be used without saving a second copy. A prior
// submission or uncertain outcome must never look like a new application.
function localReview(job:ApplicationJob) {
  if (appliedBefore(job)) return 'check';
  const rows=readLocal('tracker',[]).filter(item=>isTracked(job,[item]));
  if (!rows.length) return 'new';
  const [row]=rows;
  if (rows.length!==1 || row.date || row.receipt || row.interview || row.offer || row.pack?.confirmation ||
      row.pack?.deliveryApproval || row.timeline?.some(event=>['Applied','Submission unverified'].includes(event.status)) ||
      !['Saved','Interested','Preparing application','Ready for review'].includes(row.status)) return 'check';
  return row.pack ? 'saved' : 'new';
}

// Build the two local files once per draft, before the user chooses a
// destination. Ignore slow results after an edit, template switch or close.
function useDraftFiles(draft:Draft|null, template:Template) {
  type Files={draft:Draft,template:Template,resume:Blob,letter:Blob};
  const [files,setFiles]=useState<Files|null>(null);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    setFiles(null);setFailed(false);
    if (!draft || !draft.resumeText.trim() || !draft.letterText.trim()) return;
    let active=true;
    const timer=setTimeout(async()=>{
      try {
        const resume=await renderApplicationDocx(draft.resumeText,'resume',template);
        if (!active) return;
        const letter=await renderApplicationDocx(draft.letterText,'letter',template);
        if (active) setFiles({draft,template,resume,letter});
      } catch { if (active) setFailed(true); }
    },350);
    return ()=>{active=false;clearTimeout(timer);};
  },[draft,template]);
  return {files:files?.draft===draft && files.template===template ? files : null,failed};
}

export default function Apply({ job:originalJob, versions, setVersions, base, setBase, close, tracked, prepared, showDirect, country='worldwide', manualEntry=false }:Props) {
  const handoff = useRef<HTMLDivElement>(null);
  const [step,setStep]=useState<Step>('match');
  function go(step:Step) {
    const target=dialog.current?.querySelector<HTMLElement>('[data-review-step="'+step+'"]');
    if (!target) return;
    setStep(step);
    target.focus({preventScroll:true});
    target.scrollIntoView({block:step==='finish'?'center':'start'});
  }
  const [manualLink,setManualLink] = useState('');
  // A board listing never names its employer form. The applicant may supply
  // the page they reached. Only a recognized employer portal is accepted.
  const fromBoard = !prepared && !manualEntry && !!safeHttps(originalJob.applyUrl) && !originalJob.metadataOnly &&
    originalJob.source!=='Himalayas' && boardName(originalJob.applyUrl)!=='Himalayas' &&
    !resolveAtsUrl(originalJob) && !submissionPartner(registry,originalJob,prepared);
  const canAddLink = !originalJob.applyUrl && !prepared || fromBoard;
  const publicLink = fromBoard ? pastedAtsLink(manualLink) : safeHttps(manualLink.trim());
  const invalidLink = !!manualLink.trim() && (!/^https:\/\//i.test(manualLink.trim()) || !publicLink || publicLink.length>applicationUrlLimit);
  const job = canAddLink && publicLink && !invalidLink
    ? {...originalJob,applyUrl:publicLink,source:new URL(publicLink).hostname} : originalJob;
  const dialog = useRef<HTMLDialogElement>(null);
  const [input, setInput] = useState(base?.text ?? '');
  const [version, setVersion] = useState(base?.id ?? '');
  const [inputName,setInputName] = useState(base?.name ?? '');
  const [prior] = useState(()=>!prepared && !manualEntry ? reviewedDescription(originalJob) : null);
  const [description, setDescription] = useState(prepared?.pickedDescription ?? prior?.text ?? job.description ?? '');
  const [questions,setQuestions]=useState<PublicQuestion[]>([]);
  const [name, setName] = useState(() => {
    const profile = readLocal('profile', {}) as Record<string,string>;
    return profile.name || [profile.givenName, profile.familyName].filter(Boolean).join(' ');
  });
  const warning = React.useMemo(() => resumeWarning(input), [input]);
  const [tailoring,setTailoring]=useState<Tailoring>('honest');
  const [template,setTemplate] = useState<Template>('classic');
  const [bank] = useState(savedAnswers);
  const [profileId]=useState(activeProfileId);
  const [preferences]=useState(readJobPreferences);
  const listedPay=publishedPay(job);
  const payNote=preferences && paySignal(job,preferences);
  const suggested=React.useMemo(()=>contactSuggestions(input),[input]);
  const [corrections,setCorrections]=useState<Record<string,string>>({});
  const [answers,setAnswers]=useState(bank.answers);
  const partner = submissionPartner(registry,job,prepared);
  const directSend=!!partner && !manualEntry && !prepared && !canAddLink && !!singleTarget(job);
  const [single,setSingle]=useState<SingleDraft|null>(null);
  const allDetails:Record<string,string>={...suggested,...bank.profile,...corrections};
  // This route accepts only contact data. An omitted full name must never
  // be reconstructed from a saved pair of component fields after review.
  const profile:Record<string,string>=partner ? {name:allDetails.name??'',email:allDetails.email??'',tel:allDetails.tel??''} : allDetails;
  const inferred=Object.keys(suggested).filter(key=>!Object.hasOwn(bank.profile,key));
  // Prefer an already connected desktop at entry. Later connection
  // changes must never turn a manual approval into an extension transfer.
  const [manual,setManual]=useState(()=>bridgeStatus()!=='ready');
  const [include,setInclude] = useState(false);
  const [omitted,setOmitted] = useState<Set<string>>(()=>new Set());
  const reviewRows=[
    ...Object.entries(profile).filter(([,value])=>value.trim()).map(([key,value])=>({id:'field:'+key,question:bankFields[key],value:String(value)})),
    ...(partner ? [] : answers.flatMap(({question,value},i)=>value.trim() ? [{id:'answer:'+i,question,value}] : [])),
  ];
  const includedProfile=include ? Object.fromEntries(Object.entries(profile).filter(([key,value])=>value.trim()&&!omitted.has('field:'+key))) : {};
  const includedAnswers=include && !partner ? answers.filter(({value},i)=>value.trim()&&!omitted.has('answer:'+i)) : [];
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
  // Keep the generated version in this sheet only. Switching versions goes
  // through revise() just like typing, invalidating the estimate and approval.
  const [generatedResume,setGeneratedResume]=useState(prepared?.draft?.resumeText ?? '');
  const ranking = useRef<AbortController | null>(null);
  const [rankingStatus,setRankingStatus] = useState('');
  const [ranked,setRanked] = useState(false);
  const accuracy=useAccuracyCheck(template);
  const {approved}=accuracy;
  const [transfer, setTransfer] = useState<{ packet:string, expires:number } | null>(null);
  useEffect(() => {
    if (!transfer) return;
    if (prepared?.paused || prepared?.dryRun) {setTransfer(null);return;}
    const expire = () => { if (Date.now() >= transfer.expires) setTransfer(null); };
    const timer = setTimeout(expire, Math.max(0,transfer.expires - Date.now()));
    // End an open one-minute transfer if another tab changes its
    // application record, cap or queue. A new share must recheck them.
    function changed(event:StorageEvent) {
      if (!event.key || event.key==='careerkit:tracker' || event.key==='careerkit:autopilot') setTransfer(null);
    }
    document.addEventListener('visibilitychange', expire);
    window.addEventListener('storage',changed);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', expire);
      window.removeEventListener('storage',changed);
    };
  }, [transfer,prepared?.paused,prepared?.dryRun]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [inTracker, setInTracker] = useState(tracked);
  const [trackMessage, setTrackMessage] = useState('');
  const [readingJob,setReadingJob] = useState(false);
  const [queuedNotice,setQueuedNotice]=useState('');
  // The posting can name the employer better than a listing's board label.
  // Use it in the drafts only. Job identity keeps the listing's own value.
  const [pageCompany,setPageCompany] = useState('');
  const [importedJob,setImportedJob] = useState<{text:string,validUntil:number|null}|null>(null);
  const [opened,setOpened] = useState(false);
  // A file or one-minute share can leave this page before its employer
  // tab opens. Keep that approved review immutable for receipt matching.
  const [reserved,setReserved] = useState<ReturnType<typeof validatePack>>();
  const locked=opened || !!reserved;
  const [submissionFile,setSubmissionFile] = useState('');
  const [outcome,setOutcome] = useState('reviewing');
  const [reviewSaved,setReviewSaved] = useState(false);
  const [selfReported,setSelfReported] = useState(false);
  const [report,setReport] = useState<ReturnType<typeof reviewMatch> | null>(() =>
    prepared?.draft ? reviewMatch(input, description, job.title) : null);
  function currentScore() {
    if (!draft || !description.trim()) return null;
    if (report) return report.score;
    const latest = reviewMatch(draft.resumeText,description,job.title);
    setReport(latest);
    return latest.score;
  }
  const savedVersion = versions.find(v => v.id === version);
  const resumeName = inputName || savedVersion?.name || '';
  const comparison:{previous:string,update?:()=>boolean}|undefined=!prepared && !locked && draft && inTracker && report?.score!=null
    ? compareSavedMatch(job,resumeName,baseId,report.score) : undefined;
  const displayedName = savedVersion ? savedResumeLabel(savedVersion,versions) : resumeLabel(resumeName,'Pasted text');
  const sourceUrl = safeHttps(job.applyUrl);
  const [assisted,setAssisted]=useState<ReturnType<typeof validatePack>>();
  const result=useExtensionResult(selfReported ? undefined : assisted);
  const trackerUpdate=useHandoffStatus(locked&&!selfReported,reviewId,sourceUrl,job.title,job.company,result.revision);
  const reported=selfReported || !!trackerUpdate?.closed;
  useEffect(()=>{
    if (trackerUpdate || selfReported) setTransfer(null);
  },[trackerUpdate,selfReported]);
  const [webReview,setWebReview]=useState<FormReview|null>(null);
  const form=partner && prepared?.draft && !prepared.picked && !manualEntry && !locked ? formTarget(job,readSession()) : undefined;
  let contact;
  if (partner && include) {
    try { contact = contactProfile(includedProfile); } catch { /* Show missing details next to the export. */ }
  }
  // Retain the source URL for credit and record identity. Opening a public
  // listing never authorizes a form fill, an extension write or a queue pick.
  const typed = manualEntry || canAddLink;
  const destination = typed ? directAtsUrl(sourceUrl) : resolveAtsUrl(job);
  const route = directDestination(destination);
  // These links are for manual navigation only. They never become an
  // extension destination, a submission, a receipt or an Autopilot job.
  const external=!!sourceUrl && !destination && !partner && !prepared;
  const path=external && !invalidLink ? employerPath(job) ?? listingPath(job) : null;
  const externalForm=path && path.kind!=='listing' ? path : null;
  const [previous,setPrevious]=useState(()=>external ? localReview(job) : 'new');
  useEffect(()=>{
    if (!external) return;
    function refresh() { setPrevious(localReview(job)); }
    refresh();
    function changed(event:StorageEvent) {
      if (!event.key || event.key==='careerkit:tracker') refresh();
    }
    window.addEventListener('storage',changed);
    return ()=>window.removeEventListener('storage',changed);
  },[external,sourceUrl,job.title,job.company]);
  // Checked on every render, so an outcome recorded in another tab counts.
  const earlier = prepared || opened || reserved ? undefined : appliedBefore(job);
  const portal = route?.provider || '';
  const canImport = !!route;
  const host = destination ? new URL(destination).hostname : partner && sourceUrl ? new URL(sourceUrl).hostname : '';
  const applyLabel = 'Open '+portal+(route?.form?' form':' posting');
  const paused=!!(prepared?.paused || prepared?.dryRun);
  const attachments=useDraftFiles((destination || partner || externalForm) && !paused ? draft : null,template);
  const employer=useEmployer({...job,directEmployer:!!route && !paused && (typed || !!job.directEmployer)},
    (!draft || job.metadataOnly && !dirty) && !generating && !busy && !readingJob && !locked && !description.trim() ? acceptDescription : null);
  const canLookup = !paused && (!prepared || prepared.picked) && !!destination && !!greenhouseRequest(job);
  const roleOnly=!!(route || externalForm) && !!originalJob.metadataOnly && !typed && !prepared && !description.trim();
  const lookup = canLookup && !description.trim() && !generating && !locked;
  function postingExpired() {
    return isExpired(job) || employer.expired() ||
      !!(prepared?.pickedUntil && prepared.pickedUntil<=Date.now()) || !!(prior && prior.until<=Date.now()) ||
      !!(destination && !typed && !withinPublicationWindow(job)) || !!(importedJob?.validUntil && importedJob.validUntil<=Date.now());
  }
  const connected=!!employer.target?.form && !manual && !reserved;
  const waiting=['waiting','reading'].includes(employer.phase);
  function acceptDescription(text:string,company='') {
    setDescription(text);setPageCompany(company);
    if (input.trim()) void generate(input,version,inputName,text,company);
  }
  const readGreenhouse=lookup && !waiting && <GreenhouseImport job={job} ready={!!input.trim()} disabled={busy||dirty}
    reading={readingJob} setReading={active=>{setReadingJob(active);if (active) revokeApproval();}} receive={(text,validUntil,prompts=[])=>{
      setQuestions(prompts);setAnswers(current=>withMissingQuestions(prompts,current));setImportedJob({text,validUntil});setError('');acceptDescription(text);
    }}/>;
  const canLaunch = !earlier && !readingJob && !waiting && !trackerUpdate && !reported && !postingExpired() && !paused && !invalidLink && (!job.applyUrl || !!sourceUrl);
  useEffect(()=>{
    if (opened) {
      handoff.current?.focus({preventScroll:false});
      handoff.current?.scrollIntoView({block:'center'});
    }
  },[opened,!!result.review]);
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
  async function generate(text:string, id:string, fileName=inputName, posting=description, employerName=pageCompany, mode=tailoring) {
    setGenerating(true);setInclude(false);setOmitted(new Set());revokeApproval(); setRanked(false); setRankingStatus('');
    try {
      await new Promise<void>(resolve=>requestAnimationFrame(()=>window.setTimeout(resolve,0)));
      if(!dialog.current?.open) return;
      if (!posting.trim() && !roleOnly) throw new Error('Paste the job description so the draft can reflect the role.');
      const source={resume:text,title:job.title,company:employerName||job.company,name,tailoring:mode,letterDate:letterDate(),links:allDetails};
      const result = posting.trim() ? prepareApplication({...source,description:posting}) : prepareRoleDraft(source);
      setDraft(result); setGeneratedResume(result.resumeText); setDirty(false); setStep('match');
      setReport(posting.trim() ? reviewMatch(text,posting,job.title) : null);
      setBase({id, name:versions.find(v => v.id === id)?.name ?? fileName, text});
      if (dialog.current) dialog.current.scrollTop = 0;
    } catch (cause) { setDraft(null);setReport(null);setError(message(cause)); } finally {setGenerating(false);}
  }
  useEffect(() => {
    const element = dialog.current!;
    const trigger=document.activeElement;
    element.showModal();
    if (!prepared?.draft && base?.text && (description.trim() || roleOnly)) generate(base.text, base.id);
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
      const next = prepareApplication({resume:input,description,title:job.title,company:pageCompany||job.company,name,tailoring,letterDate:letterDate(),links:allDetails},order);
      const unchanged = next.letterText === draft.letterText && next.resumeText === draft.resumeText;
      setDraft(next); setGeneratedResume(next.resumeText); setRanked(!ranked);
      setReport(reviewMatch(input,description,job.title));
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
  function exit() { if (locked || confirmDiscard()) close(); }
  async function importFile(file?:File) {
    if (!file) return;
    setBusy(true); setError('');
    try {
      const text = await extractResume(file);
      if (!dialog.current?.open) return;
      const imported={id:'',name:resumeLabel(file.name),text};
      const saved=!prepared && setVersions ? confirmSharedUpload(imported,versions,profileId) : null;
      if (saved) { setVersions?.(saved.resumes);setBase(saved.next); }
      const item=saved?.next ?? imported;
      setInput(text); setVersion(item.id); setInputName(item.name);
      if (description.trim() || roleOnly) generate(text,item.id,item.name);
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }
  function revise(change:Partial<Draft>) {
    if (!draft) return;
    setDraft({ ...draft, ...change }); revokeApproval(); setDirty(true); setRankingStatus('');
    if (change.resumeText !== undefined) setReport(null);
  }
  function toggleField(id:string) {
    const next=new Set(omitted);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    if (next.size===reviewRows.length) setInclude(false);
    setOmitted(next);
    revokeApproval();
  }
  function editDetails() {
    setInclude(false);revokeApproval();
  }
  const saveDefault=!prepared && !locked && !!input.trim() && <ResumeSave
    base={{id:version,name:inputName,text:input}} versions={versions} disabled={approved||busy||readingJob}
    onSaved={(item,updated)=>{
      setVersion(item.id);setInputName(item.name);setVersions?.(updated);setBase(item);
    }}/>;
  function pack() {
    if (!approved || !draft || !baseId) throw new Error('Review both documents before continuing.');
    return validatePack({
      jobId:reviewId,title:job.title,company:job.company,sourceUrl,template,baseId,at:new Date().toISOString(),
      resumeText:draft.resumeText.trim(),letterText:draft.letterText.trim(),
      resumeVersion:(resumeName || 'Pasted resume').slice(0,220)+' · '+baseId.slice(0,8),
      profile:includedProfile,answers:includedAnswers
    });
  }
  async function copy(value:string) {
    try {await navigator.clipboard.writeText(value);setStatus('Copied. Clear the clipboard when finished.');setError('');}
    catch {setError('Clipboard unavailable. Select the text and use Copy on your device.');}
  }
  function reserveReview(mode:'manual'|'partner'|'extension'|'form') {
    // PDFs and DOCX downloads remain local, even when applications are
    // paused. Every transferable review goes through the same limits.
    if (destination || mode==='partner' || mode==='form' || prepared) {
      checkHandoff(readLocal('tracker',[]),job,readSession()?.filters,baseId,reserved);
    }
    if (reserved) return reserved;
    // A browser form must never produce a recoverable extension delivery approval.
    const snapshot=mode==='partner' ? submissionPack(registry,job,prepared,pack())
      : mode==='form' ? validatePack({...pack(),profile:contact,answers:[]}) : pack();
    if (!snapshot) throw new Error('Review both documents before continuing.');
    const score=currentScore();
    if (prepared) {
      const problem=prepared.onOpen(score,snapshot);
      if (problem) throw new Error(problem);
    } else {
      const result=recordReview(job,resumeName,score,snapshot);
      if (external && result==='exists') setPrevious(localReview(job));
      if (result!=='added') throw new Error(result==='exists'?'Already tracked. Check the existing record before applying again.':'Unable to save this record. Check storage or use a shorter link.');
    }
    if (mode==='extension' || mode==='manual' && route?.form && !connected) setReserved(snapshot);
    setInTracker(true);setError('');
    return snapshot;
  }
  function checkRecipient(event:React.MouseEvent<HTMLButtonElement>) {
    if (!event.isTrusted || !directSend || !approved || !canLaunch || locked || busy || postingExpired() || !attachments.files) return;
    try {
      const snapshot=pack();
      if (!snapshot || !singleTarget(job) || activeProfileId()!==profileId) throw new Error('Check this job and your selected profile again.');
      if (!canStart(job)) throw new Error('Already tracked. Check the existing record before applying again.');
      if (JSON.stringify(savedAnswers())!==JSON.stringify(bank) ||
          (version && !readLocal('resumes',[]).some((v:Version)=>v.id===version && v.text===input))) {
        throw new Error('Your profile or resume changed. Close this review and reopen the posting.');
      }
      checkHandoff(readLocal('tracker',[]),job,readSession()?.filters,baseId,undefined);
      setSingle({job,pack:snapshot,files:attachments.files,profile:allDetails,answers,profileId,score:currentScore(),
        mode:tailoring,current:applicantSnapshot(),listedPay});
    } catch (cause) {setError(message(cause));}
  }
  function fillEmployer(event:React.MouseEvent<HTMLButtonElement>) {
    if (!event.isTrusted || !approved || !canLaunch || locked || busy || postingExpired() || !contact || !form) return;
    try {
      const session=readSession();
      const target=formTarget(job,session);
      const files=attachments.files;
      if (!target || target.origin===location.origin || !session || target.url!==form.url || !files || document.visibilityState!=='visible') {
        throw new Error('Check the queue and files again. Nothing has been shared.');
      }
      const makeFile=(blob:Blob,name:string)=>{
        if (!blob.size || blob.size>1000000) throw new Error('Each document must be under 1 MB.');
        return new File([blob],name,{type:docxMime});
      };
      const resume=makeFile(files.resume,'Resume.docx'),letter=makeFile(files.letter,'Cover-Letter.docx');
      const snapshot=reserveReview('form');
      const revision=readSession()?.revision;
      if (!snapshot || !revision) throw new Error('The queue changed. Check Tracker before continuing.');
      setWebReview({target,pack:snapshot,revision,resume,letter});
      setOpened(true);setStep('finish');setTransfer(null);
    } catch(cause) {setError(message(cause));}
  }
  // Returns true once the review is saved and the employer link may open.
  function launch(button?:HTMLButtonElement | 'export',localReview=false) {
    if (!approved || opened || busy || !draft || !canLaunch || postingExpired()) return false;
    try {
      const snapshot=reserveReview(button==='export'||localReview?'partner':'manual');
      setOpened(true); setStep('finish'); setTransfer(null);
      if (button === 'export' || localReview) {
        // The paired handoff opens a local review page only. A separate
        // confirmation in the extension is required for any network request.
        const file = JSON.stringify(packetFor(snapshot));
        setSubmissionFile(file); setTransfer(null); setStatus('');
        if (button && button!=='export') employer.start(button,'review',packetFor(snapshot));
        else download('aspirantsforyou-review-'+reviewId+'.json',file,'application/json');
        return false;
      }
      if (!destination || !route || directAtsUrl(route.destination)!==destination) return false;
      if (button && connected) {
        setAssisted(snapshot);
        employer.start(button,'prepare',packetFor(snapshot));
        return false;
      }
      return true;
    } catch(cause){
      setError(message(cause));
      requestAnimationFrame(()=>dialog.current?.querySelector<HTMLElement>('.launch-error')?.focus());
      return false;
    }
  }
  async function save(kind:'resume'|'letter'|'application'|'transfer',format='docx') {
    if (!approved || !draft || busy || invalidLink) return;
    setBusy(true); setError(''); setStatus('');
    const filename = job.title.toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,55).replace(/^-|-$/g,'') || 'application';
    try {
      if (kind === 'application' || kind === 'transfer') {
        setTransfer(null);
        if (!route?.form || !canLaunch || postingExpired()) throw new Error('Only a current direct employer form can receive an application.');
        if (kind==='transfer' && location.origin!==import.meta.env.CAREERKIT_SITE) throw new Error('Use the paired AspirantsForYou site.');
        const packet=packetFor(reserveReview('extension'));
        validateApplication(packet);
        if (kind === 'transfer') {
          setTransfer({ packet:JSON.stringify(packet), expires:Date.now()+60_000 });
          return;
        }
        download(filename + '-aspirantsforyou.json',JSON.stringify(packet),'application/json');
        setStatus('On the permitted employer form, open AspirantsForYou and import this JSON. Review each field before filling. Keep the file private.');
      } else {
        const render = format==='pdf' ? renderApplicationPdf : renderApplicationDocx;
        const blob = format==='docx' && attachments.files ? attachments.files[kind]
          : await render(kind === 'resume' ? draft.resumeText : draft.letterText,kind,template);
        download(filename + '-' + (kind === 'resume' ? 'resume' : 'cover-letter') + '.'+format,blob,format==='pdf'?'application/pdf':docxMime);
      }
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }
  const prompts=importedJob?.text===description?questions:[];
  const missing=portal==='Greenhouse'?candidatePrompts(prompts,answers).filter(row=>row.required&&
    (row.key?!profile[row.key]?.trim():row.index!=null&&!answers[row.index]?.value.trim())):[];
  function switchMode(next:Tailoring) {
    if(locked || busy || readingJob || waiting || generating || !confirmDiscard()) return;
    setTailoring(next);
    if(draft) void generate(input,version,inputName,description,pageCompany,next);
  }
  const readPosting=employer.target && !locked && !postingExpired() && !description.trim() && <div className="connected-import">
      <strong>{input.trim() ? 'Resume ready · '+displayedName : 'Get the job description'}</strong>
      {waiting ? <>
        <p role="status">In the {portal} tab, open AspirantsForYou from the Chrome toolbar and choose <strong>Read job &amp; return to AspirantsForYou</strong>. This request lasts ten minutes.</p>
        <button onClick={employer.cancel}>Cancel import</button>
      </> : <>
        <p>Open the public posting and approve a one-time read in the extension. {input.trim() ? 'AspirantsForYou will return here with your match estimate and both drafts.' : 'Then choose your resume to prepare both drafts.'} Your resume stays here.</p>
        <button className="primary" id="careerkit-read-job" disabled={busy||readingJob}
          onClick={event=>{revokeApproval();employer.start(event.currentTarget,'read');}}>Get job from {portal} <ArrowUpRight size={16}/></button>
      </>}
    </div>;
  const next=external && !(externalForm && opened) && !reported && !trackerUpdate && !paused
    ? previous==='check' ? 'Tracker' : externalForm ? 'Form' : path ? 'Listing' : 'Find job' : undefined;
  const nextStep=next && (postingExpired() ? <span role="status">This job has expired.</span>
    : previous==='check' ? <a className="primary" href="/application-tracker/" target="_blank" rel="noopener noreferrer">Check existing application <ArrowUpRight size={16}/></a>
    : externalForm && draft && previous==='new' && !approved ? <button className="primary" type="button" disabled>{path?.label}</button>
    : path ? <a className="primary" href={path.url} target="_blank" rel="noopener noreferrer" onClick={event=>{
        if (postingExpired() || localReview(job)==='check' || (employerPath(job) ?? listingPath(job))?.url!==path.url) {
          event.preventDefault();
          setPrevious(localReview(job));
          setError('The posting or its Tracker record has changed. Check the job before continuing.');
          return;
        }
        // Opening the blank form alone never saves a pack. With review
        // consent, use the exact same frozen files for the return step.
        if (externalForm && approved && previous==='new' && !locked) {
          if (!event.isTrusted || busy || !canLaunch) {event.preventDefault();return;}
          try {
            reserveReview('manual');
            setOpened(true);setStep('finish');
          } catch (cause) {
            event.preventDefault();setError(message(cause));
          }
        }
      }}>{path.label} <ArrowUpRight size={16}/></a>
    : <button className="primary" onClick={()=>void copy(job.title+' · '+job.company)}>Copy title and company</button>);
  return <dialog ref={dialog} className="apply-sheet" spellCheck={false} aria-labelledby="apply-title" onCancel={event => {event.preventDefault(); exit();}}>
    <div className="sheet-head">
      <Brand company={job.company}/>
      <div><span className="eyebrow"><LockKeyhole size={14}/> {draft ? 'Review application' : 'Prepare application'}</span>
        <h2 id="apply-title">{job.title}</h2><strong>{job.company}</strong></div>
      {!!draft && report?.score!=null && <span className="sheet-score">{report.score}% estimated match</span>}
      <button className="icon" aria-label="Close application" onClick={exit}><X size={19}/></button>
    </div>
    {single ? <SingleDelivery draft={single} back={()=>{setSingle(null);revokeApproval();setStep('preview');}}/> : <>
    <ApplicationSteps
      active={!draft?'match':step} ready={!!draft&&!generating}
      approved={approved} opened={opened || reported || !!trackerUpdate} direct={!!destination||!!partner||!!externalForm} paused={paused} go={go} next={next}/>
    {next && (!draft || !externalForm || previous!=='new') && <p className="board-notice"><strong>{externalForm ? externalForm.portal+' · Manual application' : 'External listing — no direct apply'}</strong>
      {previous==='check' ? 'Check the existing application before applying again.'
        : externalForm ? 'This form opens blank. Upload your resume and submit on the employer’s site.'
        : path ? 'Open the listing and follow the employer’s application instructions.'
        : 'Copy the job title and company to find the role on the employer’s careers page.'}
      {' '}Opening a link shares no documents.
      {!draft && nextStep}
      {showDirect && !opened && <button type="button" disabled={busy||generating} onClick={()=>{
        if (confirmDiscard()) showDirect();
      }}>Show direct jobs instead <ArrowRight size={15}/></button>}</p>}
    {!paused && portal && !lookup && !draft && <p className="board-notice"><strong>{portal} · Document review</strong>{host} · Review the form and submit there.
      {portal==='Workday' && <> Use your browser’s password manager to create an account or sign in. Enter any code on Workday yourself, then continue on that tab. AspirantsForYou cannot access your email or credentials.</>}</p>}
    {prepared?.dryRun && <p role="status" className="notice">Dry run · Review your drafts locally. Employer links, extension transfer and Tracker handoff are disabled.</p>}
    {employer.notice && <p role="alert" className="notice">{employer.notice}</p>}
    {(employer.phase==='received' || importedJob && importedJob.text===description) && <p className="job-imported"><Check size={16}/> Job description imported from {portal} · Check the requirements before continuing.{!!pageCompany && pageCompany!==job.company && ' The posting names the employer '+pageCompany+'.'}</p>}
    {earlier && !reported && !trackerUpdate && <div role="status" className="notice applied-before">
      <strong>You already applied to this job</strong>
      <p>Tracker has {earlier.title} · {earlier.company} as {earlier.status}{earlier.date ? ' on '+earlier.date : ''}. Applying is off here, so the employer does not get it twice. If that record is wrong, correct it in Tracker.</p>
      <a href="/application-tracker/">Open Tracker</a>
    </div>}
    {tracked && !earlier && !prepared && !external && <p role="status" className="notice">This job is already in your tracker. Check its status before applying again.</p>}
    {warning && <p role="status" className="notice">{warning}</p>}
    {generating ? <p role="status" className="notice">Checking requirements, ranking your evidence and drafting both documents on this device…</p> : !draft ? <>
      {!job.metadataOnly && <p>Use your resume to draft a single-column resume and cover letter for this job.</p>}
      {readGreenhouse}
      <fieldset disabled={busy||readingJob}>
        {job.metadataOnly && <div className="employer-description">
          {readPosting}
          {route && !paused && !postingExpired() && <a className={employer.target||lookup?'manual-posting':'primary'} href={route.link} target="_blank" rel="noopener noreferrer">
            Open job on {portal || host} <ArrowUpRight size={17}/></a>}
          {!employer.target && !canLookup && !description.trim() && <p>{input.trim()?'Resume ready. Paste the employer’s description to tailor both documents and see your match.':roleOnly?'Upload your resume for a first draft. Add the description for job-specific tailoring and a match score.':'Paste the employer’s description here, then choose a resume to prepare both documents.'}{!paused && ' You can also apply directly on that page.'}</p>}
          {!paused && canImport && !employer.target && <details><summary>Use the desktop extension instead</summary>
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
          if (selected && (description.trim() || roleOnly)) generate(selected.text, selected.id);
        }}><option value="">Choose a saved version</option>{versions.map(v => <option key={v.id} value={v.id}>{savedResumeLabel(v,versions)}</option>)}</select></label>}
        <ResumeDrop label="Import your resume" disabled={readingJob||busy} onFile={file=>void importFile(file)}/>
        {error && <p role="alert">{error} Try pasting the text below.</p>}
        <label>Standard resume<textarea placeholder="Or paste your resume here" rows={5} maxLength={100000} value={input}
          onPaste={event=>{
            if (input || !description.trim() && !roleOnly || busy || readingJob || waiting) return;
            const text=event.clipboardData.getData('text/plain');
            if (!text.trim() || text.length>100000) return;
            event.preventDefault();setVersion('');setInputName('');setInput(text);
            void generate(text,'','');
          }} onChange={e => { setVersion(''); setInputName(''); setInput(e.target.value); }}/></label>
        {saveDefault}
        <label>Sign the cover letter as (optional)<input value={name} maxLength={240} onChange={e => setName(e.target.value)}/></label>
        {!job.metadataOnly && <details open={!job.description || job.descriptionTruncated}><summary>Job description {job.descriptionTruncated && '· excerpt only'}</summary>
          <label>Replace with the full description if needed<textarea rows={6} maxLength={100000} value={description} onChange={e => setDescription(e.target.value)}/></label></details>}
        <p className="muted">Your resume stays on this device. Reload to clear any unsaved text.</p>
        <button className="primary" disabled={!input.trim() || !description.trim() && !roleOnly} onClick={() => generate(input,version)}>{roleOnly?'Draft from job title':'Prepare both documents'}</button>
        {base && <button onClick={() => {setBase(null); setInput(''); setVersion(''); setInputName('');}}>Forget session resume</button>}
      </fieldset>
    </> : <>
      {!locked&&<>
        {!!(destination || externalForm && previous==='new') && !paused && <section className="app-next" aria-label="Next action">
          <strong role="status">{missing.length?'Needs input · '+missing.length+' required '+(missing.length===1?'answer':'answers'):approved?'Reviewed · Ready to open '+(externalForm?.portal || portal):'Draft ready · Nothing sent'}</strong>
          <p>{displayedName} · {bank.answers.length} saved {bank.answers.length===1?'answer':'answers'}.
            {' '}{externalForm ? externalForm.portal+' · Manual only. This form opens blank. Copy your details, attach the files and submit there.'
              : connected?'Check your details and include the answers you want to share. Approve autofill in Chrome, then submit on '+portal+'.'
              : 'Check your documents here. Upload them and submit on '+portal+'.'}</p>
          {portal==='Workday'&&<p>Complete sign-in, codes and required steps on Workday yourself.</p>}
          <button type="button" onClick={()=>go('preview')}>{missing.length?'Answer missing questions':'Check details and answers'} <ArrowDown size={15}/></button>
          {employer.target?.form && manual && <button type="button" onClick={()=>{setManual(false);revokeApproval();go('preview');}}>Use Chrome autofill</button>}
        </section>}
        <TailoringChoice mode={tailoring} change={switchMode} disabled={busy||readingJob||waiting}/>
        {draft.sameAsHonest && <p className="notice" role="status">For this job, Aggressive made the same resume as Honest. The matching skills and work were already first. The cover letter still uses more of your examples.</p>}
        {!!draft.missingLinks?.length && <p className="notice" role="status">Your resume says {draft.missingLinks.join(' and ')} without the web address, so it cannot be clicked. Add the address in <a href="/profile/">Profile</a>, then reopen this job.</p>}
      </>}
      <div data-review-step="match" tabIndex={-1} onFocus={()=>setStep('match')}>
        {roleOnly ? <section className="notice" aria-label="Role-based drafts">
          <strong>Resume and cover letter drafted for {job.company}</strong>
          <p>These drafts use your resume and the job title. The posting lacks a description, so there’s no match score yet. Add the full description to tailor both drafts.</p>
          {dirty ? <p>Save any edits before replacing these drafts.</p> : readPosting || readGreenhouse}
        </section> : <MatchSummary report={report} excerpt={!!job.descriptionTruncated && description === job.description}/>}
        {comparison && <div className="actions">
          <span>Tracker saved {comparison.previous}% for this job. This review scores {report?.score}%.</span>
          {comparison.update && <button type="button" disabled={busy} onClick={()=>{
            setTrackMessage(comparison.update?.() ? 'Updated only the saved match. Documents and status are unchanged.' :
              'The record changed or could not be saved. Check Tracker.');
          }}>Update saved match</button>}
        </div>}
        {!!prior && description===prior.text && <p className="job-imported">Using the description you reviewed for this job in this tab.</p>}
        {!roleOnly && <details className="application-posting">
          <summary>Check the job description</summary>
          <pre tabIndex={0}>{description}</pre>
        </details>}
        <div className="actions">
          {!prepared?.draft && <button disabled={busy||locked||readingJob||waiting} onClick={() => { if (confirmDiscard()) {revokeApproval();setDraft(null);setTransfer(null);setDirty(false);setStatus('');setError('');setCorrections({});setAnswers(withMissingQuestions(questions,bank.answers));} }}>Change resume or job description</button>}
          {!roleOnly && <button disabled={busy} onClick={() => setReport(reviewMatch(draft.resumeText, description, job.title))}>Recalculate match</button>}

        </div>
        {country && !typed && (!prepared || prepared.onCapture) && !paused && !locked && !!destination && originalJob.metadataOnly && description.trim() && <details className="panel">
          <summary>Use this description in Autopilot</summary>
          <p>Check that the text belongs to this posting and contains no private information. The queue keeps this description in this tab for up to 24 hours. Remove the job, clear the queue or close the tab to discard it.</p>
          <button disabled={busy || postingExpired()} onClick={()=>{
            const deadline=Math.min(prior?.until ?? Infinity, importedJob?.validUntil ?? Infinity, employer.deadline ?? Infinity, prepared?.pickedUntil ?? Infinity);
            const until=Number.isFinite(deadline) ? deadline : null;
            const result=prepared?.onCapture ? prepared.onCapture(description,until)
              : addToQueue(originalJob,country,description,until??undefined);
            setQueuedNotice(result.message);
          }}>Add reviewed description to queue</button>
          {queuedNotice && <p role="status">{queuedNotice} {!prepared && <a href="/autopilot/">Review queue</a>}</p>}
        </details>}
      </div>
      <div data-review-step="drafts" tabIndex={-1} onFocus={()=>setStep('drafts')}>
        {saveDefault}
        {!roleOnly && draft.candidates.length >= 2 && !dirty && <details className="local-rank">
          <summary>Optional on-device AI · Choose work examples</summary>
          <p>Let Chrome’s built-in English model pick two examples from your resume for the summary and letter. It reads only the matching examples and a posting excerpt on this device. No downloads or cloud processing.</p>
          <button disabled={busy||locked} onClick={()=>void chooseEvidence()}>{ranked ? 'Restore standard drafts' : 'Use on-device AI'}</button>
          {rankingStatus && <p role="status">{rankingStatus}</p>}
        </details>}
        <DocumentReview allow={[job.title,job.company,pageCompany,name,letterDate(),...Object.values(profile)]} original={input} name={displayedName} draft={draft} edited={dirty} template={template}
          generatedResume={generatedResume} onUseResume={busy||locked||readingJob||waiting ? undefined : resumeText=>revise({resumeText})}
          onReviewDetails={()=>go('preview')} reconfirm={accuracy.reconfirm} onTemplate={t=>{
            if (t===template || locked || busy) return;
            setTemplate(t);
            revokeApproval('template');
          }}/>
        <h3 className="edit-title">Edit drafts</h3>
        <div className="columns">
          <label>{roleOnly||tailoring==='off'?'Resume draft':'Tailored resume'}<textarea readOnly={busy || locked || readingJob || waiting} rows={14} maxLength={100000} value={draft.resumeText} onChange={e => revise({ resumeText:e.target.value })}/></label>
          <label>Cover letter<textarea readOnly={busy || locked || readingJob || waiting} rows={14} maxLength={12000} value={draft.letterText} onChange={e => revise({ letterText:e.target.value })}/></label>
        </div>
        <div className="actions">
          <button onClick={()=>void copy(draft.resumeText)}>Copy resume</button>
          <button onClick={()=>void copy(draft.letterText)}>Copy letter</button>
          <small>Letter · {draft.letterText.trim().split(/\s+/).filter(Boolean).length} words</small>
        </div>
        <LikelyQuestions resume={input} title={job.title} description={description} copy={copy}/>
      </div>
      <div data-review-step="preview" tabIndex={-1} onFocus={()=>setStep('preview')}>
        {!directSend && !!(destination || partner || externalForm) && !paused && <CandidateForm
          profile={profile}
          answers={partner ? [] : answers} portal={externalForm?.portal || portal}
          manual={bank.manual} letter={draft.letterText} questions={prompts} locked={busy||readingJob||locked} copy={copy}
          onProfile={(field,value)=>{setCorrections(prev=>({...prev,[field]:value}));editDetails();}}
          onAnswer={(i,value)=>{setAnswers(prev=>prev.map((a,j)=>j===i?{...a,value}:a));editDetails();}}/>}
        {!!(destination || partner) && !paused && !locked && <p className="muted" role="status">
          {attachments.files ? 'Resume and cover letter ready as DOCX files on this device. Nothing uploaded.'
            : attachments.failed ? 'Could not prepare the DOCX files. Check the drafts and retry with the download buttons.'
            : draft.resumeText.trim() && draft.letterText.trim() ? 'Preparing both DOCX files locally…' : 'Complete both documents to prepare the files.'}
        </p>}
        {listedPay && (payNote || profile.salary) && <p className={payNote==='Below pay floor'?'notice':'muted'}>
          Posted pay · {listedPay}{payNote && <> · {payNote}</>}.
          {profile.salary && <> Check your salary answer against this range. The posted range never changes your saved answer.</>}
        </p>}
        {!directSend && <details className="answer-review"><summary>Review answers · {include?'Included':'Private'}</summary>
          {bank.error && <p role="alert">{bank.error}</p>}
          {!!inferred.length && <p>From your resume · {inferred.map(key=>bankFields[key]).join(', ')}. Check these suggestions before including them. Saved answers take priority.</p>}
          {reviewRows.length ? <>
            <p>Omit any details you want to keep out of this job’s record and extension transfer. Check your documents separately.</p>
            {reviewRows.map(({id,question,value})=>
              <div key={id} className="answer-line">
                <div><b>{question}</b>{value}</div>
                <div className="answer-tools">
                  <button onClick={()=>void copy(value)}>Copy</button>
                  <button disabled={busy||locked} onClick={()=>toggleField(id)}
                    aria-label={(omitted.has(id)?'Restore ':'Omit ')+question}>{omitted.has(id)?'Restore':'Omit'}</button>
                </div>
              </div>)}
            <button aria-pressed={include} disabled={busy||locked||omitted.size===reviewRows.length} onClick={event=>{
              if (!include) {
                const panel=event.currentTarget.closest('details');
                if (panel) panel.open=false;
                requestAnimationFrame(()=>go('preview'));
              }
              setInclude(!include);revokeApproval();
            }}>{include?'Remove answers from pack':'Include reviewed answers'}</button>
          </> : <p>Save optional contact details and screening answers in Apply → Answer bank for your next application.</p>}
          {!!bank.manual.length && <><p>Canada · Check your eligibility for this job. These answers stay out of the extension and tracker pack.</p>
            {bank.manual.map(({question,value})=><div className="answer-line" key={question}><div><b>{question}</b>{value}</div><button onClick={()=>void copy(value)}>Copy manually</button></div>)}</>}
        </details>}
        <div className="review-consent">
          {canAddLink && !opened && (!externalForm || !!manualLink) && <>
            <label>{fromBoard?'Employer application link (optional)':'Public job link (optional)'}
              <input type="url" autoComplete="off" placeholder="https://" value={manualLink} disabled={busy||locked}
                aria-invalid={invalidLink} onChange={e=>{setManualLink(e.target.value);revokeApproval();}}/>
            </label>
            {invalidLink && <p role="alert">{fromBoard ? 'This is not a supported employer posting. Use the job page on Greenhouse, Lever, Ashby, Workday, SmartRecruiters or iCIMS, or clear this field.'
              : 'Use a public HTTPS job link up to 2,048 characters without credentials or a custom port.'}</p>}
            {fromBoard && publicLink && <p role="status">Check that this page is for {job.title} at {job.company} before you approve.</p>}
            {!sourceUrl && <p>Paste a supported employer posting URL to open its form after review, or save the documents here.</p>}
          </>}
          {!locked && employer.target?.form && <div className="apply-method">
            <button aria-pressed={!manual} onClick={()=>{setManual(false);revokeApproval();}}>With extension</button>
            <button aria-pressed={manual} onClick={()=>{setManual(true);revokeApproval();}}>Manual</button>
          </div>}
          <HandoffPreview directSend={directSend} intake={!!partner} webForm={!!form || !!webReview} connected={connected}
            host={externalForm ? new URL(externalForm.url).hostname : host} portal={externalForm?.portal || portal} paused={paused}
            template={template} resume={draft.resumeText} letter={draft.letterText}
            answers={partner ? Object.entries(contact ?? {}).map(([key,value])=>({question:bankFields[key],value:String(value)}))
              : include ? reviewRows.filter(({id})=>!omitted.has(id)) : []}/>
          {!opened && !paused && destination && (connected ? <p id="apply-instructions">
            <strong>Open form with extension</strong> saves this review in Tracker and opens {portal}. These files{include?' and selected answers':''} replace the extension’s session drafts. It keeps the posting link. In Chrome, open the toolbar extension and choose Review fields to fill. You decide what to fill and when to submit.
          </p> : <p id="apply-instructions">
            Download your files below. <strong>{applyLabel}</strong> saves your drafts in Tracker and opens {host}.
            Upload only the reviewed files and submit there.
          </p>)}
          {externalForm && !locked && previous==='new' && <p>Download both files below. After review, opening the form saves your drafts and any included answers in Tracker on this device. Return here to record what happened.</p>}
          {connected && !include && reviewRows.length>0 && <p><button type="button" onClick={()=>{
            const fields=dialog.current?.querySelector<HTMLDetailsElement>('.answer-review');
            if (fields) {fields.open=true;fields.querySelector('summary')?.focus();}
          }}>Choose details to share</button> Your contact fields and answers are excluded until you choose Include reviewed answers.</p>}
          {accuracy.reminder}
          <label className="check"><input {...accuracy.inputProps} type="checkbox" checked={approved}
            disabled={busy || readingJob || waiting || locked || invalidLink || !baseId || !draft.resumeText.trim() || !draft.letterText.trim()}
            onChange={e => e.target.checked ? accuracy.confirm() : revokeApproval()}/> I reviewed both documents and confirm they are accurate.</label>
        </div>
      </div>
      <div className="actions file-downloads" data-review-step={paused?'finish':undefined} tabIndex={-1}>
        <button disabled={busy || !approved} onClick={() => void save('resume')}><Download size={15}/> Resume DOCX</button>
        <button disabled={busy || !approved} onClick={() => void save('letter')}><Download size={15}/> Cover letter DOCX</button>
        <button disabled={busy || !approved} onClick={()=>void save('resume','pdf')}><Download size={15}/> Resume PDF</button>
        <button disabled={busy || !approved} onClick={()=>void save('letter','pdf')}><Download size={15}/> Cover letter PDF</button>
      </div>
      {form && <section className="notice">
        <strong>Autopilot · {form.company}</strong>
        <p>Check your details and both documents, then choose Fill employer form. The employer can read them immediately. You’ll review the completed form here and submit it yourself.</p>
        {!include ? <p>Choose Review answers, then Include reviewed answers to share your name, email and optional phone number.</p>
          : !contact && <p>Check your name, email and phone number in Application details.</p>}
      </section>}
      {partner && !directSend && !form && !locked && <section className="notice">
        <strong>Automatic submission with desktop Chrome</strong>
        <p>{job.company} · {host} · Employer approval expires <time dateTime={partner.expires}>{new Date(partner.expires).toLocaleString()}</time>.</p>
        <p>Save both documents and the contact details below in Tracker. Review them in the extension before sending. Screening answers stay out of the transfer.</p>
        {!include ? <p>Open <strong>Review answers</strong>, check your contact details and select <strong>Include reviewed answers</strong>.</p>
          : contact ? <p>{contact.name} · {contact.email}{contact.tel && ' · '+contact.tel}</p>
          : <p>Check your name, email and optional phone number in Profile, then reopen this job.</p>}
        {employer.canReview && <button disabled={!approved || busy || !canLaunch || !contact} onClick={()=>launch('export')}>
          <Download size={15}/> Save in Tracker and export for automatic submission
        </button>}
        <button disabled={!approved || busy || !canLaunch} onClick={()=>launch()}>Save documents in Tracker</button>
      </section>}
      {route?.form && !connected && !paused && !reported && !trackerUpdate && !submissionFile && <details className="form-help" onToggle={e=>{if (!e.currentTarget.open) setTransfer(null);}}>
        <summary>Desktop extension · Optional</summary>
        <p>On a phone, download your documents and upload them on the application page. No extension is needed.</p>
        <p>On desktop Chrome, use the <a href="/help/#extension" target="_blank" rel="noopener noreferrer">extension</a> to import your reviewed application on this tab.
          Keep the posting link for matching receipts. {portal==='Workday' ? 'Complete Workday sign-in and application fields manually.' : 'Then open the job, select Apply there and use the extension on permitted forms to review fields and attachments before filling.'}</p>
        <p id="extension-storage" className="notice">{reserved ?
          'This review is locked in Tracker. You can share the same copy again before filling without using another slot.' :
          <><strong>Sharing or exporting saves a locked review in Tracker.</strong> This stores both documents and included answers locally and uses one daily slot. For files only, use the PDF or DOCX buttons above.</>}</p>
        <div className="actions">
          {location.origin === import.meta.env.CAREERKIT_SITE && <button disabled={busy || !approved || !canLaunch} aria-describedby="extension-storage" onClick={() => void save('transfer')}><Puzzle size={15}/> Share with extension</button>}
          <button disabled={busy || !approved || !canLaunch} aria-describedby="extension-storage" onClick={() => void save('application')}><Puzzle size={15}/> Export for extension</button>
        </div>
      </details>}
      {transfer && approved && !trackerUpdate && !reported && <div className="notice">
        <div className="share-summary"><strong>{job.title} · {job.company}</strong>
          <span>Sharing ends at <time dateTime={new Date(transfer.expires).toISOString()}>{new Date(transfer.expires).toLocaleTimeString()}</time></span>
        </div>
        <div hidden inert aria-hidden="true"><textarea hidden readOnly autoComplete="off" aria-hidden="true" id="careerkit-approved-application" data-expires={transfer.expires} value={transfer.packet}/></div>
        <p role="status">For the next minute, open the extension on this tab and choose <strong>Import from AspirantsForYou</strong>. Check the job details and confirm to keep a copy in the extension session.</p>
        <button onClick={() => setTransfer(null)}>End sharing</button>
      </div>}
      {next && !locked && (!externalForm || previous!=='new') && <div className="local-review-action">
        {previous==='new' ? <>
          <button disabled={!approved || busy || !canLaunch} onClick={()=>launch()}>Save documents in Tracker</button>
          <span>Optional. Keeps both drafts and included answers here. Nothing is submitted.</span>
        </> : previous==='saved' ? <span role="status">You already saved documents for this job. You can download these drafts without saving again.</span>
          : <span>Check Tracker for an earlier submission before continuing.</span>}
      </div>}
    </>}
    {busy && !ranking.current && <p role="status">Processing on this device…</p>}
    {draft && error && <div className="launch-error" role="alert" tabIndex={-1}>{error} <a href="/application-tracker/" target="_blank" rel="noopener noreferrer">Check Tracker <ArrowUpRight size={15}/></a></div>}
    {status && <p role="status">{status}</p>}
    {prepared?.paused && !prepared.dryRun && !opened && <p role="status">Checks are paused. You can still review, copy and download these drafts. Resume the queue to recheck availability before sharing.</p>}
    {draft && locked && <div className="auto-handoff" data-review-step={opened || trackerUpdate || reported ? 'finish' : undefined} ref={handoff} tabIndex={-1}>
        <strong>{reported ? 'Outcome recorded' : 'Saved in Tracker'}</strong>
        {!reported && !trackerUpdate && !webReview && !submissionFile && !result.review && <p role="status">{employer.phase==='failed'?'Handoff failed · Nothing sent. Use the employer form below.':
          employer.phase==='sharing'?'Opening the form · No receipt yet.':
          assisted && employer.phase==='shared' ? result.stage || 'Draft shared with the extension · Nothing submitted by AspirantsForYou.' :
          destination||externalForm?'Needs input · Submit on the employer form, then check for confirmation.':'Draft only · Nothing sent.'}</p>}
        {!reported && result.review}
        {trackerUpdate && (!result.review || reported) && <p role="status">{trackerUpdate.message}</p>}
        {webReview ? !reported && <EmployerForm review={webReview} job={job}/> : submissionFile ? trackerUpdate?.closed ? null : <>
          {employer.phase==='sharing' ? <p role="status">Opening the private extension review…</p>
            : employer.phase==='shared' ? <p role="status">Draft shared locally. Check the outcome in the extension before taking any further action.</p>
            : <p role="status">Nothing has been sent by this page. In the AspirantsForYou extension, open <strong>Options → Automatic submission</strong>. Select the private JSON file, check the documents and destination, then authorize the batch.</p>}
          <p>After the run, open Applications and choose <strong>Send update to Tracker</strong> in the paired extension. You can also export and import the outcome file. Check any unverified result before applying again.</p>
          <button onClick={()=>download('aspirantsforyou-review-'+reviewId+'.json',submissionFile,'application/json')}>{employer.phase==='idle'?'Download the same review again':'Download review file'}</button>
        </> : !destination ? !reported && <p>{externalForm ? 'Return after submitting on '+externalForm.portal+' to record the outcome below.' : path ? 'Open the listing and follow the employer’s instructions to submit.' : 'Apply on the employer’s site.'}</p> : !reported && !result.review && (employer.phase==='shared' ? <p>{!result.stage && <>Open AspirantsForYou in the Chrome toolbar on {portal}. Choose <strong>Review fields to fill</strong>, answer missing questions, then <strong>Approve and fill</strong>. You submit on the employer’s form. </>}Reopen the toolbar on the form to check for a receipt. If available, choose <strong>Review result in Apply</strong>.</p>
          : employer.phase==='sharing'? null
          : <p>{opened || trackerUpdate ? 'Finish the application on the employer’s site. Return here to record the result.' :
            'Extension copy prepared. Nothing has been submitted. Open this job below when you are ready.'}</p>)}
        {!!(destination || externalForm || webReview) && !reported && !result.review && !submissionFile && <p>Mark Applied only after you see confirmation. If you sent the form and have no receipt, choose Submission unverified to avoid reapplying.</p>}
        {opened && !reported && externalForm && !postingExpired() && employerPath(job)?.url===externalForm.url && <p>No new tab? <a href={externalForm.url} target="_blank" rel="noopener noreferrer">Reopen {externalForm.portal} <ArrowUpRight size={15}/></a></p>}
        {opened && !submissionFile && !result.review && destination && !reported && !paused && !postingExpired() && <p>No new tab? <a href={destination} target="_blank" rel="noopener noreferrer">Reopen posting <ArrowUpRight size={15}/></a></p>}
        <a className="tracked" href="/application-tracker/">In Tracker · Update status</a>
        {!submissionFile && !!(destination || externalForm || webReview) && !reported && !result.review && <div className="actions">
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
            else setSelfReported(true);
            setError('');
          }}>Save outcome</button>
        </div>}
        {reviewSaved && !reported && outcome==='reviewing' && <p role="status">Saved as Ready for review in Tracker. No submission recorded. You can update the outcome later.</p>}
        {selfReported && <p role="status">You recorded this application as {outcome === 'confirmed' ? 'Applied' : 'Submission unverified'}.</p>}
        <button onClick={exit}>{prepared ? 'Back to queue' : 'Done'}</button>
    </div>}
    {!locked && <div className="sheet-foot">
      {!directSend && !prepared && !inTracker && !(external && draft) && <button disabled={busy || invalidLink} onClick={track}><ClipboardList size={15}/> Track application</button>}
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
    {draft && next && <div className="apply-dock external-dock" data-review-step={opened?undefined:'finish'} tabIndex={-1} onFocus={()=>setStep('finish')}>
      {!approved && !postingExpired() ? <button className="review-first" onClick={accuracy.goToCheck}>Review first <ArrowDown size={15}/></button>
        : <span className="ready-note">{previous==='check' ? 'Check your application status.'
          : externalForm && previous==='new' ? 'Saves drafts locally and opens a blank form. You submit.'
          : externalForm ? 'Attach your documents and submit on the employer’s site.'
          : path ? 'Follow the instructions on the listing to apply.'
          : 'Look for this job on the employer’s careers page.'}</span>}
      {nextStep}
    </div>}
    {draft && !external && !opened && !paused && !reported && !trackerUpdate && <div className="apply-dock" data-review-step="finish" tabIndex={-1} onFocus={()=>setStep('finish')}>
      {postingExpired() ? <span role="status">This job has expired.</span>
        : earlier ? <span className="ready-note">You already applied. You can still download these drafts.</span>
        : !approved ? <button className="review-first" onClick={accuracy.goToCheck}>Review first <ArrowDown size={15}/></button>
        : directSend ? <span className="ready-note">Review details before sending.</span>
        : form ? <span className="ready-note">{contact?'Shares files and contact details. You submit.':'Include reviewed contact details first.'}</span>
        : partner ? <span className="ready-note">{!contact?'Review your contact details first.':'You authorize sending in the extension.'}</span>
        : <span className="ready-note">{connected?'Review fields in the Chrome toolbar.':destination ? 'Opens a new tab. You submit on the employer’s site.' : 'Save a copy in Tracker on this device.'}</span>}
      {directSend ? <button type="button" className="primary" disabled={!approved || busy || !canLaunch || !attachments.files}
        onClick={checkRecipient}>Check employer requirements <ArrowUpRight size={16}/></button>
      : form ? <button className="primary" disabled={!approved || busy || !canLaunch || !contact || !attachments.files}
        onClick={fillEmployer}>Fill employer form <ArrowDown size={15}/></button>
      : partner ? <button id={employer.canReview?'careerkit-review-pack':undefined} className="primary" disabled={!approved || busy || !canLaunch || !contact}
        onClick={event=>employer.canReview ? launch(event.currentTarget,true) : launch('export')}>
        {employer.canReview ? <><Puzzle size={15}/> Open review in extension</> : <><Download size={15}/> Export for extension review</>}
      </button> : destination && !connected && approved && !busy && canLaunch ? <a className="primary" href={destination} target="_blank" rel="noopener noreferrer"
        onClick={event=>{if (!launch()) event.preventDefault();}} aria-describedby="apply-instructions">{applyLabel} <ArrowUpRight size={17}/></a>
      : <button id={connected?'careerkit-send-job':undefined} className="primary" disabled={!approved || busy || !canLaunch}
        onClick={event=>launch(connected ? event.currentTarget : undefined)}
        aria-describedby={destination?'apply-instructions':undefined}>
        {destination ? <>{connected?'Open form with extension':applyLabel} <ArrowUpRight size={17}/></> : 'Save documents in Tracker'}
      </button>}
    </div>}
    </>}
  </dialog>;
}
