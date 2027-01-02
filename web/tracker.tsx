import {firstTrackerDate,lastTrackerDate,validTrackerDate,checkedPack,outcomeUpdates} from './lib/outcome-updates.mjs';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, CalendarDays, Check, ChevronLeft, ChevronRight, ClipboardList, Columns3, Copy, Download, List, Mail, MapPin, Pencil, Plus, Search, X } from 'lucide-react';
import { csvCell, download, readLocal, saveLocal } from './lib/local.mjs';
import { Brand } from './brand';
import { applyLabel,applyTarget,groupOf } from './lib/one-tap.mjs';
import { useTapResults } from './use-tap-results';
import { confirmationSource, sendStatus, trackerEvidence } from './lib/send-status.mjs';
import { upcomingEvents } from './lib/insights.mjs';
import { safeHttps } from './lib/jobs.mjs';
import { getCalendarMonth, localDateKey } from './lib/calendar.mjs';
import { bankFields, progressDetails, validatePack } from './lib/records.mjs';
import {
  applicationUrlLimit, trackerStatuses as statuses, timelineKinds, validateTimeline, readTimeline,
  withTrackerEvent, progressUpdate, canonicalJobUrl, outstandingReview, recordReportedOutcome,
  duplicateDrafts, mergeDraft,
} from './lib/track-job.mjs';
import { expandsInitial } from './lib/name-header.mjs';
import { resumeLabel } from '../extension/resume-name.mjs';
import { employerPath, listingPath } from './lib/employer-path.mjs';
import { recoverReview } from './lib/partner-export.mjs';
import { partnerFor,validatePartners } from '../extension/employer-target.mjs';
import { partners,fixture } from '../extension/partners.mjs';
import {ReceiptCheck,type ReceiptSaved} from './receipt-check';
import {forgetLookup} from './lib/single-delivery.mjs';
import './tracker.css';
import ApplicationInbox,{useInbox} from './inbox';
import {FollowUp} from './follow-up';
import {followUpAgenda,suggestedFollowUp} from './lib/follow-up.mjs';

const registry=validatePartners(partners,fixture);

const dateFields = ['date','interview','followup'];
const dateHelp = 'Use a date with a four-digit year from 1900 to 2100.';
const blank = { title:'', company:'', country:'', url:'', resume:'', date:'', interview:'', followup:'', notes:'', status:'Saved', score:'', sponsorship:'', recruiter:'', offer:'',
  source:'',salary:'',method:'',failureReason:'',nextAction:'',receipt:'' };
const labels = { title:'Job title', company:'Company', country:'Country', url:'Application link', resume:'Resume version', date:'Application date', interview:'Interview date', followup:'Follow-up date', notes:'Notes', status:'Status', score:'Estimated match (%)', sponsorship:'Visa sponsorship', recruiter:'Recruiter contact', offer:'Offer details',
  source:'Job source', salary:'Salary and currency', method:'Submission method', failureReason:'Failure reason', nextAction:'Next action', receipt:'Receipt reference' };
const identity = (record: typeof blank) => [record.company, record.title, record.country ?? ''].map(value => value.trim().toLowerCase().replace(/\s+/g, ' ')).join('|');

type Pack = NonNullable<ReturnType<typeof validatePack>>;
type Application = typeof blank & {id:string, pack?:Pack, timeline?:ReturnType<typeof validateTimeline>};
type Field = keyof typeof blank;
const trackerFields = Object.keys(blank) as Field[];
const essential:Field[] = ['title','company','status','date','followup','nextAction'];
const recovery:Field[] = ['failureReason'];
const extra = trackerFields.filter(field => !essential.includes(field) && !recovery.includes(field) && field !== 'notes');
const savedName = () => {const p=readLocal('profile',{}) as Record<string,string>;return p.name || [p.givenName,p.familyName].filter(Boolean).join(' ');};
const readApplications = ():Application[] => readLocal('tracker',[]).map(item => ({...blank,...item,timeline:readTimeline(item.timeline)}));
const maxFileSize = 8_000_000;
const packFields:Field[] = ['title','company','url'];

function Timeline({item}:{item:Application}) {
  const events=item.timeline ?? [];
  return <details className="tr-history">
    <summary>Application timeline</summary>
    {!events.length ? <p className="muted">No changes logged for this older record.</p> : <>
      <p className="muted">Times show when each change was recorded. A status alone does not confirm a submission.</p>
      <ol>{events.slice().reverse().map((event,index)=>
        <li key={index}><strong>{event.status}</strong>
          <span>{event.kind==='progress' ? progressDetails(event)?.summary : timelineKinds[event.kind]} · <time dateTime={event.at}>{new Date(event.at).toLocaleString()}</time></span>
        </li>)}</ol>
      {events.length===100 && <p className="muted">Showing the latest 100 changes.</p>}
    </>}
  </details>;
}

// Export the frozen copy, even when the default resume has since changed.
function ReviewedFiles({pack,kind}:{pack:Pack,kind:'resume'|'letter'}) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  const label=kind==='resume'?'Resume':'Cover letter';
  async function save(format:'pdf'|'docx') {
    if (busy) return;
    setBusy(true); setError(false);
    try {
      const {renderApplicationPdf,renderApplicationDocx}=await import('./lib/document-layout.mjs');
      const render=format==='pdf'?renderApplicationPdf:renderApplicationDocx;
      const file=await render(kind==='resume'?pack.resumeText:pack.letterText,kind,pack.template);
      const title=pack.title.toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,55).replace(/^-|-$/g,'') || 'application';
      download(title+'-'+(kind==='resume'?'resume':'cover-letter')+'.'+format,file,
        format==='pdf'?'application/pdf':'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  return <div className="tr-downloads" aria-busy={busy}>
    <button type="button" disabled={busy} onClick={()=>void save('pdf')}><Download aria-hidden size={15}/>{label} PDF</button>
    <button type="button" disabled={busy} aria-label={label+' DOCX'} onClick={()=>void save('docx')}>DOCX</button>
    {error && <small role="alert">Couldn’t create this file. Try the other format or copy the text from Reviewed application in Edit.</small>}
  </div>;
}

function canReopen(item:Application) {
  return outstandingReview(item) && !item.timeline?.some(event=>['Applied','Submission unverified'].includes(event.status));
}

// A verification step or a failed fill can still be completed by hand.
// Only resume the exact open review, never an uncertain submission.
const canContinue=(item:Application)=>item.status==='Ready for review' ||
  !!(item.pack && ['Failed','Human verification required'].includes(item.status) && canReopen(item));

// A tracker row keeps the reviewed URL. Never honor extra feed or command
// fields injected into a restored record.
function trackedPosting({title,company,source,url}:Application) {
  return {title,company,source,url};
}

type Report = (item:Application,report:'confirmed'|'unverified')=>void;

type OwnerJob={id:string,key:string,title:string,company:string,url:string,state:string,laptop?:boolean};
function Evidence({item,owner}:{item:Application,owner?:OwnerJob}) {
  const text=owner ? sendStatus(owner) : trackerEvidence(item);
  const receipt=owner && text.startsWith('Sent') && trackerEvidence(item);
  return text ? <><span className="tr-meta">{text}</span>
    {receipt && receipt===item.receipt && <span className="tr-meta">{receipt}</span>}</> : null;
}

function ReadyActions({item,report}:{item:Application,report:Report}) {
  const [copyMessage,setCopyMessage]=useState('');
  let pack;
  try { pack=checkedPack(item); }
  catch { return <small className="tr-meta">Check the saved documents in Edit. The review could not be verified.</small>; }
  if (!canReopen(item))
    return <small className="tr-meta">Check your previous submission before applying again.</small>;
  if (pack?.deliveryApproval) return <small className="tr-meta">Check the extension for a submission update.</small>;
  const posting=trackedPosting(item);
  const route=employerPath(posting) ?? listingPath(posting) ??
    (pack && partnerFor(registry,item.url,item.company) ?
      {kind:'posting',url:item.url,portal:item.company,label:'Open employer posting'} : null);
  async function copyRole() {
    try {
      await navigator.clipboard.writeText(item.title+' · '+item.company);
      setCopyMessage('Copied. Search on the company’s careers page.');
    } catch { setCopyMessage('Select and copy the job title and company above.'); }
  }
  const started=item.timeline?.some(event=>event.kind==='progress');
  return <div className="tr-ready">
    {route ? <>
      <small>No submission recorded. {started?'Check the original tab first. A new form may be blank.'
        : route.kind==='listing'?'Follow the listing to the employer’s form.':'Finish on '+route.portal+'. This link opens the page without filling it.'}</small>
      <a className="primary" href={route.url} target="_blank" rel="noopener noreferrer">{route.label}<ArrowUpRight size={16} aria-hidden/></a>
    </> : <>
      <small>No submission recorded. Find this role on the company’s careers page.</small>
      <button type="button" onClick={()=>void copyRole()}><Copy size={15} aria-hidden/>Copy title and company</button>
      {copyMessage && <small role="status">{copyMessage}</small>}
    </>}
    {pack && <>
      <ReviewedFiles pack={pack} kind="resume"/>
      <ReviewedFiles pack={pack} kind="letter"/>
      <details className="tr-report">
        <summary>Already submitted?</summary>
        <small>Only after submitting on the employer’s site. This records your report and sends nothing.</small>
        <button type="button" onClick={()=>report(item,'confirmed')}>I received confirmation</button>
        <button type="button" onClick={()=>report(item,'unverified')}>I submitted without confirmation</button>
      </details>
    </>}
  </div>;
}

function ReviewedApplication({item}:{item:Application}) {
  let pack;
  try { pack = checkedPack(item); }
  catch { return <p role="alert">The saved review is invalid or belongs to a different job.</p>; }
  if (!pack) return null;
  const {confirmation} = pack;
  const recovery = recoverReview(registry,item);
  const posting = employerPath(trackedPosting(item))?.url;
  const source = safeHttps(pack.sourceUrl);
  // Drafts made before the full-name fix keep the short name until replaced.
  const fullName = pack.profile?.name ?? savedName();
  const oldName = canReopen(item) && !confirmation && [pack.resumeText,pack.letterText.split('\n').slice(-1)[0]]
    .map(text=>text.split('\n')[0].trim()).find(line=>expandsInitial(line,fullName));
  return <details className="tr-pack">
    <summary>Reviewed application</summary>
    <p>{pack.title} · {pack.company}<br/>{new Date(pack.at).toLocaleString()} · {resumeLabel(pack.resumeVersion)} · {pack.template}</p>
    {oldName && <p className="notice">This older draft says {oldName}. New drafts use your full name, {fullName}. Open the job and prepare it again before you apply.</p>}
    {!posting && source && <p className="muted">Listing source · {new URL(source).hostname}</p>}
    <p>{confirmation ? <>{confirmationSource(item)} · {new Date(confirmation.at).toLocaleString()}{confirmation.reference && <> · Employer reference <bdi>{confirmation.reference}</bdi></>}</>
      : 'No confirmation saved.'}</p>
    {posting && !confirmation && !pack.deliveryApproval && canReopen(item) &&
      <a className="tr-posting" href={posting} target="_blank" rel="noopener noreferrer">
        Reopen posting on {new URL(posting).hostname} <ArrowUpRight size={16}/>
      </a>}
    {recovery && <>
      <p>Lost the review tab? Check the extension history first. Only use this file if no submission was attempted.</p>
      <button type="button" onClick={()=>{
        const current=readApplications().filter(row=>row.id===item.id);
        if (current.length!==1 || recoverReview(registry,current[0])!==recovery)
          return alert('This review changed or is no longer eligible. Reopen Tracker.');
        download('aspirantsforyou-reviewed-application.json',recovery,'application/json');
      }}>Download review file</button>
    </>}
    <p className="muted">This copy records what you reviewed. Edits on the employer site may differ. The job title, company and link stay tied to this copy.</p>
    <label>Reviewed resume<textarea readOnly rows={6} value={pack.resumeText}/></label>
    <ReviewedFiles pack={pack} kind="resume"/>
    <label>Reviewed cover letter<textarea readOnly rows={6} value={pack.letterText}/></label>
    <ReviewedFiles pack={pack} kind="letter"/>
    {Object.entries(pack.profile ?? {}).map(([key,value])=>value ? <label key={key}>{bankFields[key] ?? key}<input readOnly value={String(value)}/></label> : null)}
    {(pack.answers ?? []).map(({question,value})=><label key={question}>{question}<textarea rows={2} readOnly value={value}/></label>)}
  </details>;
}

const trackerViews = [['Board',Columns3],['List',List],['Calendar',CalendarDays]] as const;

function shortDate(date:string) {
  return new Date(date+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric'});
}

// Contact someone only after an application went out and is still open.
const canFollowUp=(item:Application)=>['Applied','Recruiter contacted','Assessment','Interview scheduled'].includes(item.status);

function BoardCard({item,edit,report,owner,saved}:{item:Application,edit:()=>void,report:Report,owner?:OwnerJob,saved:ReceiptSaved}) {
  const review=canContinue(item) && !owner;
  const interview=item.status==='Interview scheduled' && item.interview && validTrackerDate(item.interview);
  return <div><button className="tr-card" onClick={edit}>
    <span className="tr-company"><Brand company={item.company}/>{item.company}<Pencil size={15}/></span>
    <strong>{item.title}</strong>
    {item.country && <span className="tr-place"><MapPin size={16}/>{item.country}</span>}
    {interview ? <span className="tr-date"><CalendarDays size={16}/>{shortDate(item.interview)}</span>
      : item.status==='Applied' && item.date && validTrackerDate(item.date)
        ? <span className="tr-score"><Check size={16}/>Applied {shortDate(item.date)}</span>
        : item.score && <span className="tr-score" title="Match when last saved"><Check size={16}/>Saved · {item.score}% match</span>}
    <Evidence item={item} owner={owner}/>
    {item.nextAction && <span className="tr-meta">Next · {item.nextAction}</span>}
    {review && <span className="tr-meta">Review details</span>}
  </button>{!owner && item.status==='Submission unverified' && <ReceiptCheck item={item} saved={saved}/>}{review && <ReadyActions item={item} report={report}/>}</div>;
}

export default function Tracker() {
  const [records,setRecords] = useState(readApplications);
  const inbox=useInbox();
  const [mailRole,setMailRole]=useState<{id:string,recruiter?:boolean}|null>(null);
  const unread=inbox.mail?.filter(m=>!m.read).length??0;
  const mailCounts=new Map<string,number>();
  const pendingReplies=new Map<string,Set<string>>();
  for (const m of inbox.mail??[]) if(m.applicationId) {
    mailCounts.set(m.applicationId,(mailCounts.get(m.applicationId)??0)+1);
    if(!m.read && ['Recruiter','Interview','Assessment','Offer','Rejection','Verification'].includes(m.category)){
      const categories=pendingReplies.get(m.applicationId)??new Set<string>();
      categories.add(m.category);
      pendingReplies.set(m.applicationId,categories);
    }
  }
  const recruiterReply=records.find(row=>pendingReplies.get(row.id)?.has('Recruiter'));
  const results=useTapResults(true);
  // Pending, blocked and failed cloud attempts are separate from saved
  // reviews. Never offer a second form for a job the service is handling.
  const jobs:OwnerJob[]=results.jobs ?? [];
  const owners=new Map(jobs.filter(job=>job.key && applyTarget(job.url)?.key===job.key).map(job=>[job.key,job]));
  const ownerFor=(item:Application)=>{
    const job=owners.get(applyTarget(item.url)?.key ?? '');
    return job?.title===item.title && job?.company===item.company ? job : undefined;
  };
  const displayed=new Set(records.map(item=>ownerFor(item)?.id));
  const activity=jobs.filter(job=>!displayed.has(job.id));
  const count=(group:string)=>results.jobs?.filter(job=>groupOf(job)===group).length??0;
  const progress=count('progress'), needs=count('needs'), failed=count('failed');
  useEffect(()=>{
    if(results.jobs) setRecords(readApplications());
  },[results.jobs]);
  const [draft,setDraft] = useState<Application>({...blank,id:''});
  const opened = useRef<Application|undefined>(undefined);
  const dialog = useRef<HTMLDialogElement>(null);
  const [problem,setProblem] = useState('');
  const [message,setMessage] = useState('');
  const [query,setQuery] = useState('');
  const [today,setToday] = useState(() => new Date());
  const next = React.useMemo(()=>upcomingEvents(records,today)[0],[records,today]);
  const [view,setView] = useState('List');
  const [status,setStatus] = useState('');
  const [monthOffset,setMonthOffset] = useState(0);
  const month = getCalendarMonth(today.getFullYear(),today.getMonth()+monthOffset);
  const todayKey = localDateKey(today);

  // Only route to a view, never put a company, job ID or private date in the URL.
  useEffect(()=>{
    function openView() {
      const hash=location.hash;
      setMailRole(hash==='#inbox'?{id:''}:null);
      setView(hash==='#calendar'?'Calendar':['#board','#review'].includes(hash)?'Board':'List');
      setQuery('');
      setStatus(hash==='#review'?'Ready for review':'');
      if(hash==='#calendar'){
        const now=new Date(), day=upcomingEvents(readApplications(),now)[0]?.day ?? now;
        setMonthOffset((day.getFullYear()-now.getFullYear())*12 + day.getMonth()-now.getMonth());
      }
    }
    openView();
    window.addEventListener('hashchange',openView);
    return ()=>window.removeEventListener('hashchange',openView);
  },[]);

  useEffect(() => {
    const sync = (event:StorageEvent) => {
      if (event.key === 'careerkit:tracker' || !event.key) setRecords(readApplications());
    };
    const timer = setInterval(() => setToday(new Date()),60_000);
    window.addEventListener('storage',sync);
    return () => { clearInterval(timer); window.removeEventListener('storage',sync); };
  },[]);

  function replace(next:Application[],expected=records) {
    const warn = dialog.current?.open ? setProblem : setMessage;
    const latest=readApplications();
    if (JSON.stringify(latest)!==JSON.stringify(expected)) {
      setRecords(latest);
      warn('Tracker changed in another tab. Review the latest records and try again.');
      return false;
    }
    if (!saveLocal('tracker',next)) {
      warn('Local storage is unavailable or full.');
      return false;
    }
    const keep=new Set(next.map(item=>item.id));
    for (const row of latest) if (!keep.has(row.id)) forgetLookup(row.id);
    setRecords(next);
    return true;
  }
  useEffect(()=>{
    // No global message listener, website read API, or extension privilege.
    // Treat even a local event as untrusted and require an exact review bind.
    if (location.origin!==import.meta.env.CAREERKIT_SITE || location.pathname!=='/application-tracker/') return;
    const receive=(event:Event)=>{
      if (!(event instanceof CustomEvent) || event.target!==document || !event.cancelable ||
          typeof event.detail!=='string' || event.detail.length>6400 || dialog.current?.open) return;
      try {
        const data=JSON.parse(event.detail);
        // A form the applicant says they submitted. It opens as a draft, and
        // only Save application adds it to Tracker.
        if (data?.kind==='careerkit-form-record') {
          const url=safeHttps(data.url), sent=new Date(data.at);
          if (data.version!==1 || Object.keys(data).some(key=>!['version','kind','title','url','at'].includes(key)) || !url || url.length>applicationUrlLimit ||
              typeof data.title!=='string' || !data.title.trim() || data.title.length>200 || !Number.isFinite(sent.valueOf()) || sent>new Date()) return;
          event.preventDefault();
          if (readApplications().some(item=>item.url && canonicalJobUrl(item.url)===canonicalJobUrl(url))) {setMessage('This application is already in Tracker.');return;}
          opened.current=undefined;
          setDraft({...blank,id:'',title:data.title.trim(),url,date:localDateKey(sent),status:'Applied'});
          setProblem('');setMessage('');
          dialog.current?.showModal();
          return;
        }
        if (data?.kind==='careerkit-extension-progress') {
          const before=readApplications();
          const change=progressUpdate(before,data);
          if (!change) return;
          event.preventDefault();
          if (!confirm('Save this extension update for '+data.title+' at '+data.company+'?\n'+change.summary+'\nThis does not confirm submission.')) return;
          if (replace(change.next,before)) setMessage('Recorded '+change.summary+' for '+data.title+' at '+data.company+'.');
          return;
        }
        const row=data?.outcomes?.[0];
        if (!Array.isArray(data?.outcomes) || data.outcomes.length!==1 || typeof row?.jobId!=='string' || !row.jobId || !row.company ||
          Object.keys(data).some(key=>!['kind','version','outcomes'].includes(key)) ||
          (row.confirmation && Object.keys(row.confirmation).some(key=>!['kind','at','reference'].includes(key))) ||
          Object.keys(row).some(key=>!['jobId','title','company','status','at','confirmation','url','template','resumeVersion'].includes(key))) return;
        const before=readApplications();
        const {next,matches}=outcomeUpdates(before,data);
        if(matches!==1) return;
        event.preventDefault();
        const status=row.status==='confirmed'?'Applied':'Submission unverified';
        if (!confirm('Save the extension report for '+row.title+' at '+row.company+' as '+status+'? Check the receipt before confirming.')) return;
        if (JSON.stringify(before)!==JSON.stringify(readApplications())) return setMessage('This application changed. Check Tracker before retrying.');
        if (replace(next,before)) setMessage('Recorded '+status+' for '+row.title+' at '+row.company+'.');
      } catch { setMessage('Unable to match this receipt. Check the job and application record.'); }
    };
    const ready=(event:Event)=>event.preventDefault();
    document.addEventListener('careerkit:receipt',receive);
    document.addEventListener('careerkit:tracker-ready',ready);
    return ()=>{
      document.removeEventListener('careerkit:tracker-ready',ready);
      document.removeEventListener('careerkit:receipt',receive);
    };
  },[]);
  function receiptSaved(reference:string) {
    setRecords(readApplications());
    setMessage('Employer receipt verified · '+reference+'. Tracker updated. No second application was sent.');
  }
  const report:Report=(item,outcome)=>{
    const latest=readApplications();
    const current=latest.filter(row=>row.id===item.id);
    if (current.length!==1 || !item.pack?.jobId || !canReopen(item) ||
        JSON.stringify(current[0])!==JSON.stringify(item) ||
        !recordReportedOutcome(item.url,outcome,item.pack.jobId)) {
      setMessage('Couldn’t save this report. Check the latest record and browser storage first.');
    } else {
      setMessage(item.title+' · '+(outcome==='confirmed'?'Recorded your confirmation.':'Submission unverified. Check for a receipt before trying again.'));
    }
    setRecords(readApplications());
  };
  function saveFollowUp(item:Application,changes:{recruiter:string,followup:string,sent?:boolean}) {
    if (changes.followup && !validTrackerDate(changes.followup)) return false;
    const next=withTrackerEvent({...item,recruiter:changes.recruiter.slice(0,400),followup:changes.followup},changes.sent?'followup':'edited');
    if (!records.some(row=>row.id===item.id) || !replace(records.map(row=>row.id===item.id?next:row))) return false;
    setMessage(changes.sent?'Recorded your follow-up with '+item.company+'.':'Follow-up saved for '+item.company+'.');
    return true;
  }
  function resetFilters() { setQuery(''); setStatus(''); }
  function editor(item?:Application) {
    opened.current=item;
    setDraft(item ?? {...blank,id:''});
    setProblem(''); setMessage('');
    const panel = dialog.current!;
    panel.querySelectorAll('details').forEach(detail=>{detail.open = false;});
    panel.showModal();
    panel.scrollTop = 0;
    panel.querySelector('input')?.focus();
    if (view==='Board' && item?.status==='Ready for review' && item.pack) {
      requestAnimationFrame(()=>{
        const review=panel.querySelector<HTMLDetailsElement>('.tr-pack');
        if (!panel.open || !review || opened.current!==item) return;
        review.open=true;
        review.querySelector('summary')?.focus();
      });
    }
  }
  function save(event:React.FormEvent) {
    event.preventDefault();
    const title = draft.title.trim(), company = draft.company.trim(), url = safeHttps(draft.url);
    if (!title || !company) return setProblem('Enter a job title and company.');
    if (![draft.date,draft.interview,draft.followup].every(validTrackerDate)) return setProblem(dateHelp);
    if (draft.url.trim() && !url) return setProblem('Enter an HTTPS application link or leave it blank.');
    if (url.length > applicationUrlLimit) return setProblem('The encoded application link exceeds ' + applicationUrlLimit + ' characters. Use a shorter public posting link.');
    if (draft.score && (!/^\d+(?:\.\d+)?$/.test(draft.score) || Number(draft.score)>100))
      return setProblem('Estimated match (%) must be blank or a number between 0 and 100.');
    const key=canonicalJobUrl(url);
    if (records.some(item => item.id !== draft.id && (identity(item) === identity(draft) || (key && canonicalJobUrl(item.url) === key))))
      return setProblem('An application for this job already exists.');
    if (draft.id && !records.some(item => item.id === draft.id)) return setProblem('This application was removed in another tab.');
    if (draft.id && JSON.stringify(editing) !== JSON.stringify(opened.current))
      return setProblem('This record changed in another tab. Reopen the application to see the latest version.');
    const changes = {...draft,title,company,url,id:draft.id || crypto.randomUUID()};
    if (editing && trackerFields.every(field=>editing[field]===changes[field])) {
      dialog.current?.close();
      return;
    }
    const item = withTrackerEvent(changes,draft.id ? 'edited' : 'created');
    if (replace(draft.id ? records.map(record => record.id === item.id ? item : record) : [item,...records])) {
      if (!draft.id) { resetFilters(); if (view!=='Board') setView('List'); }
      dialog.current?.close(); setMessage('Application saved.');
    }
  }
  const editing = draft.id ? records.find(record => record.id === draft.id) : null;
  const awaitingReceipt = editing?.method==='Employer intake' && editing.status==='Submission unverified' && !!editing.pack;
  const needsAction=['Human verification required','Failed','Submission unverified'].includes(draft.status);
  function field(name:Field) {
    const date = dateFields.includes(name);
    const update = (value:string) => setDraft({...draft,[name]:value});
    return <label key={name}>{labels[name]}
      {name === 'status' ? <select value={draft.status} onChange={e => update(e.target.value)}>{statuses.map(value => <option key={value}>{value}</option>)}</select>
      : name === 'notes' ? <textarea rows={3} maxLength={4000} value={draft.notes} onChange={e => update(e.target.value)}/>
      : <input type={date ? 'date' : name === 'url' ? 'url' : name === 'score' ? 'number' : 'text'}
        readOnly={(!!draft.pack && packFields.includes(name)) || (awaitingReceipt && ['nextAction','method','date','receipt'].includes(name))}
        min={date ? firstTrackerDate : name === 'score' ? 0 : undefined}
        max={date ? lastTrackerDate : name === 'score' ? 100 : undefined}
        step={name === 'score' ? 'any' : undefined} required={name === 'title' || name === 'company'}
        onInvalid={e => { const details = e.currentTarget.closest('details'); if (details) details.open = true; }}
        value={name === 'method' ? applyLabel(draft.method) : name === 'resume' && draft.resume && draft.resume === editing?.resume ? resumeLabel(draft.resume) : draft[name]}
        maxLength={name === 'url' ? applicationUrlLimit : 400} onChange={e => update(e.target.value)}/>}
    </label>;
  }
  const duplicates = duplicateDrafts(records);
  const visible = records.filter(item => (!status || item.status === status) &&
    [item.title,item.company,item.country,item.source,item.nextAction,item.receipt].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const calendar = visible.flatMap(item => [['Interview',item.interview],['Follow-up',item.followup]]
    .filter(([,date]) => date).map(([kind,date]) => ({kind,date,item}))).sort((a,b) => a.date.localeCompare(b.date));
  const reminders=followUpAgenda(calendar,todayKey);
  const due=[...calendar.filter(event=>event.kind==='Interview' && event.date===todayKey),
    ...reminders.filter(event=>event.when==='Today')];
  const pending=reminders.filter(event=>event.when!=='Today');
  const agenda = calendar.filter(event => month.days.some(day => day?.date === event.date));

  return <section className="wrap tracker">
    <div className="sky-banner compact tr-banner">
      <h1><span aria-hidden="true">Application </span>Tracker</h1>
      <p>{next ? <><CalendarDays size={21}/> Next {next.kind.toLowerCase()} · {next.item.company} · {shortDate(next.date)}</>
        : <>{records.length} {records.length === 1 ? 'application' : 'applications'} · Saved in this browser</>}</p>
    </div>
    <div className="tr-sections" role="group" aria-label="Tracker sections">
      <button aria-pressed={mailRole===null} onClick={()=>setMailRole(null)}><ClipboardList size={17}/> Applications</button>
      <button aria-label="Inbox" aria-pressed={mailRole!==null} onClick={()=>setMailRole({id:''})}>
        <Mail size={17}/> Inbox {!!unread&&<span title={unread+' unread'}>{unread}</span>}
      </button>
    </div>
    {mailRole!==null ? <ApplicationInbox key={JSON.stringify([mailRole.id,!!mailRole.recruiter])} store={inbox} roles={records} initialRole={mailRole.id} recruiterReplies={mailRole.recruiter}
      open={id=>{const item=records.find(r=>r.id===id); if(item) editor(item);}}/> : <>
    {recruiterReply&&<div className="actions notice" role="status">
      <span><strong>Unread in Inbox · Recruiter</strong> · {recruiterReply.title} · {recruiterReply.company}</span>
      <button onClick={()=>setMailRole({id:recruiterReply.id,recruiter:true})}>Review recruiter messages</button>
    </div>}
    {duplicates.slice(0,3).map(({draft:copy,kept})=><div className="actions notice" role="status" key={copy.id}>
      <span><strong>Same job twice?</strong> {copy.title} · {copy.company} is here as {copy.status} and as {kept.status}.</span>
      <button onClick={()=>{
        if (!confirm('Remove the '+copy.status+' copy and its prepared documents? The '+kept.status+' record and your notes stay.')) return;
        const next=mergeDraft(records,copy.id,kept.id);
        if (next && replace(next)) setMessage('Merged. One record left for this job.');
      }}>Keep the {kept.status} one</button>
    </div>)}
    {results.error ? <p className="notice" role="status">Couldn’t check application status. <button onClick={results.again}>Check status</button></p>
      : !!(progress||needs||failed) && <div className="actions notice" role="status">
        <strong>Apply</strong>
        {!!progress&&<a href="/one-tap/#progress">{progress} in progress</a>}
        {!!needs&&<a href="/one-tap/#needs">{needs} {needs===1?'needs':'need'} your attention</a>}
        {!!failed&&<a href="/one-tap/#failed">{failed} failed</a>}
      </div>}
    {!results.error && !!activity.length && <section aria-label="Recent Apply activity" className="tr-cloud">
      {activity.slice(0,3).map(job=><a key={job.id} href="/one-tap/#applications">
        <strong>{job.title} · {job.company}</strong>
        <span>{sendStatus(job)} <ArrowRight size={15} aria-hidden/></span>
      </a>)}
      {activity.length>3 && <a href="/one-tap/#applications">View all Apply activity</a>}
    </section>}
    <div className="tr-filters">
      <div className="tr-views">{trackerViews.map(([value,Icon]) => <button key={value} aria-pressed={view === value} onClick={() => setView(value)}>
        <Icon size={17}/>{value}
      </button>)}</div>
      <label><Search size={18}/><input aria-label="Search records" type="search" placeholder="Search roles or companies" value={query} onChange={e => setQuery(e.target.value)}/></label>
      <select aria-label="Filter status" value={status} onChange={e => setStatus(e.target.value)}><option value="">All statuses</option>{statuses.map(value => <option key={value}>{value}</option>)}</select>
      <button className="primary" onClick={() => editor()}><Plus size={18}/> Add application</button>
    </div>
    {!!due.length && <aside className="tr-due"><strong>Due today</strong>{due.map(({kind,item}) => <button key={kind+item.id} onClick={() => editor(item)}>{kind} · {item.company} · {item.title}{item.nextAction && ' · '+item.nextAction}</button>)}</aside>}
    {!!pending.length && <aside className="tr-due tr-reminders" aria-label="Follow-up reminders">
      <strong>Follow-ups ({pending.length})</strong>
      {pending.slice(0,3).map(({when,date,item})=><button key={item.id} onClick={()=>editor(item)}>
        <b>{when} · <time dateTime={date}>{shortDate(date)}</time></b>
        <span>{item.company} · {item.title}</span>
        <span>{item.nextAction || 'Review follow-up'}</span>
      </button>)}
      {pending.length>3 && <button onClick={()=>setView('Calendar')}>See calendar</button>}
    </aside>}
    {!visible.length && (records.length>0 || !activity.length) && view !== 'Calendar' && <div className="tr-empty"><ClipboardList size={30}/>
      {records.length ? <><h2>No matching applications</h2><button onClick={resetFilters}>Clear filters</button></>
       : <><h2>No applications yet</h2><p>Add an application here or track a role from Jobs.</p>
         <a href="/jobs/">Find jobs <ArrowRight size={16}/></a></>}</div>}
    {!!visible.length && view === 'List' && <div className="tracker-table"><table aria-label="Applications">
      <thead><tr><th>Job title</th><th>Company</th><th>Status</th><th title="Estimated resume-to-job match">Match</th><th>Follow-up</th><th>Actions</th></tr></thead>
      <tbody>{visible.map(item => <tr key={item.id} className={!ownerFor(item) && (canContinue(item) ||
        (item.status==='Submission unverified' && item.method==='Employer intake'))?'tr-pending':undefined}>
        <td><strong>{item.title}</strong>{item.source && <small className="tr-meta">{item.source}</small>}
          {pendingReplies.has(item.id)&&<small className="tr-meta">Unread · {[...pendingReplies.get(item.id)!].join(', ')}</small>}
          {mailCounts.has(item.id)&&<button className="tr-mail-link" onClick={()=>setMailRole({id:item.id})}>
            <Mail size={14}/> {mailCounts.get(item.id)} {mailCounts.get(item.id)===1?'message':'messages'}
          </button>}
        </td><td>{item.company}</td>
        <td><span className="tr-badge">{item.status}</span><Evidence item={item} owner={ownerFor(item)}/>{item.nextAction && <small className="tr-meta">Next · {item.nextAction}</small>}</td>
        <td><span className="tr-mobile">Match </span>{item.score ? item.score + '%' : '—'}</td>
        <td><span className="tr-mobile">Follow-up </span>{item.followup || (suggestedFollowUp(item) ? <>{suggestedFollowUp(item)} <small className="muted">suggested</small></> : '—')}</td>
        <td>
          <button onClick={() => editor(item)}><Pencil size={14}/> Edit</button>
          {item.status==='Submission unverified' && !ownerFor(item) && <ReceiptCheck item={item} saved={receiptSaved}/>}
          {canContinue(item) && !ownerFor(item) && <ReadyActions item={item} report={report}/>}
          {canFollowUp(item) && <FollowUp item={item} mail={inbox.mail??[]} save={changes=>saveFollowUp(item,changes)}/>}
        </td>
      </tr>)}</tbody></table></div>}
    {view === 'Board' && <div className="tr-board">{statuses.map(value => {
      const group = visible.filter(item => item.status === value);
      return group.length ? <section key={value} data-stage={value}>
        <h2>{value}<small>{group.length}</small></h2>
        {group.map(item=><BoardCard saved={receiptSaved} key={item.id} item={item} edit={()=>editor(item)} report={report} owner={ownerFor(item)}/>)}
      </section> : null;
    })}</div>}
    {view === 'Calendar' && <div className="tr-month">
      <div className="tr-nav"><button aria-label="Previous month" onClick={() => setMonthOffset(m => m-1)}><ChevronLeft size={16}/></button>
        <h2>{month.heading}</h2><button aria-label="Next month" onClick={() => setMonthOffset(m => m+1)}><ChevronRight size={16}/></button></div>
      <div className="calendar">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day => <strong key={day}>{day}</strong>)}
        {month.days.map((day,index) => <div key={index}>{day && <time dateTime={day.date} aria-current={day.date===todayKey ? 'date' : undefined}
          className={agenda.some(event => event.date === day.date) ? 'tr-scheduled' : ''}>{day.day}</time>}</div>)}
      </div>
      {agenda.map(({kind,date,item}) => <button className="tr-event" key={kind+item.id} onClick={() => editor(item)}>{date} · {kind} · {item.title} · {item.company}</button>)}
      {!agenda.length && <p>No interviews or follow-ups this month.</p>}
      <small>Reminders appear while the tracker is open.</small>
    </div>}
    <details className="tr-files"><summary>Backup and import</summary><div className="tr-actions">
        <button onClick={() => download('aspirantsforyou-applications.csv', [trackerFields.join(','), ...records.map(item => trackerFields.map(field => csvCell(field === 'method' ? applyLabel(item.method) : field === 'resume' && item.resume ? resumeLabel(item.resume) : item[field])).join(','))].join('\r\n'), 'text/csv')}>Export CSV</button>
        <button onClick={() => download('aspirantsforyou-applications.json', JSON.stringify({ version:1, records }, null, 2), 'application/json')}>Backup JSON</button>
        <label>Restore JSON<input type="file" accept=".json" onChange={async event => {
          const file = event.target.files?.[0]; event.target.value = ''; if (!file) return;
          try {
            if (file.size > maxFileSize) throw new Error();
            const backup = JSON.parse(await file.text());
            if (backup.version !== 1 || !Array.isArray(backup.records) || backup.records.length > 3000) throw new Error();
            const seen = new Set();
            const links = new Set();
            const next = backup.records.map((item: any, index: number) => {
              const fail = (message: string) => { throw new Error('Record ' + (index + 1) + '. ' + message); };
              if (!item || typeof item !== 'object' || Array.isArray(item)) fail('Each record must be an object.');
              const score = item.score == null ? '' : typeof item.score === 'number' ? String(item.score) : item.score;
              if (typeof score !== 'string' || (score.trim() && (!/^\d+(?:\.\d+)?$/.test(score.trim()) || Number(score) > 100))) {
                fail('Estimated match (%) must be blank or a number between 0 and 100.');
              }
              for (const field of trackerFields) {
                const value = field === 'score' ? score : item[field];
                if (value === undefined && !['title','company','status'].includes(field)) continue;
                if (typeof value !== 'string') fail(labels[field] + ' must be text.');
                const limit = field === 'notes' ? 4000 : field === 'url' ? applicationUrlLimit : 400;
                if (dateFields.includes(field) && !validTrackerDate(value)) fail(labels[field] + '. ' + dateHelp);
                if (value.length > limit) fail(labels[field] + ' exceeds ' + limit + ' characters.');
              }
              if (!item.title.trim() || !item.company.trim()) fail('Job title and company are required.');
              if (!statuses.includes(item.status)) fail('Choose a valid application status.');
              const link = safeHttps(item.url);
              if (item.url?.trim() && !link) fail('Backup contains unsafe application links. Use HTTPS links or leave them blank.');
              if (link.length > applicationUrlLimit) fail('The encoded application link exceeds ' + applicationUrlLimit + ' characters.');
              const key=canonicalJobUrl(link);
              if (seen.has(identity(item)) || (key && links.has(key))) fail('This application duplicates an earlier record.');
              if (key) links.add(key);
              seen.add(identity(item));
              let pack;
              try { pack = checkedPack(item); }
              catch { fail('Check the reviewed application, job details and confirmation.'); }
              let timeline;
              try { timeline=validateTimeline(item.timeline); }
              catch { fail('Check the application timeline and event dates.'); }
              return { ...Object.fromEntries(trackerFields.map(field => [field, field === 'url' ? link : field === 'score' ? score.trim() : item[field] ?? ''])), id: crypto.randomUUID(), ...(pack && {pack}), timeline };
            });
            if (confirm('Replace all current application records with this backup?') && replace(next)) { resetFilters(); setView('List'); setMessage('Backup restored.'); }
          } catch (error) { setMessage(error instanceof Error && /^Record \d+\. /.test(error.message) ? error.message : 'This backup is invalid or exceeds the import limit.'); }
        }}/></label>
        <label>Import extension outcomes<input type="file" accept=".json" onChange={async event => {
          const file = event.target.files?.[0]; event.target.value = ''; if (!file) return;
          try {
            if (file.size > maxFileSize) throw new Error();
            const backup = JSON.parse(await file.text());
            const {next,matches,confirmations} = outcomeUpdates(readApplications(),backup);
            if (!matches) { setMessage('No matching tracker records could be updated. Check the job, application URL and reviewed documents.'); return; }
            if (confirm('Import ' + matches + ' matching application ' + (matches===1 ? 'outcome' : 'outcomes') + '? ' +
              confirmations + ' marked Applied, ' + (matches-confirmations) + ' unverified. Only accept your own extension export.') &&
              replace(next)) setMessage('Extension outcomes imported.');
          } catch { setMessage('This extension outcome file is invalid or exceeds the import limit.'); }
        }}/></label>
        <button onClick={() => { if (confirm('Delete every saved application from this browser?') && replace([])) { setMessage('Applications cleared.'); resetFilters(); setView('List'); } }}>Clear records</button>
      </div><p className="muted">These exports contain private details. Back up messages separately in Inbox.</p>
    </details>
    </>}
    <p role="status">{message}</p>
    <dialog ref={dialog} className="tr-editor" aria-labelledby="tr-title">
      <div className="tr-head"><h2 id="tr-title">{draft.id ? 'Edit application' : 'Add application'}</h2>
        <button aria-label="Close editor" onClick={() => dialog.current?.close()}><X size={18}/></button></div>
      <form onSubmit={save} autoComplete="off" spellCheck={false}>
        <div className="tr-fields">{awaitingReceipt && <p>Receipt lookup needs the original attempt details. Use Notes and Follow-up date for your plans.</p>}{essential.map(field)}</div>
        {needsAction && <div className="tr-recovery">
          <p>Check the employer’s portal before retrying. A missing confirmation can still mean an application went through.</p>
          <div className="tr-fields">{recovery.map(field)}</div>
        </div>}
        <details><summary>More details</summary><div className="tr-fields">{extra.map(field)}{!needsAction && recovery.map(field)}</div>{field('notes')}</details>
        {editing && <Timeline item={editing}/>}
        {draft.pack && <ReviewedApplication item={draft}/>}
        {problem && <p role="alert">{problem}</p>}
        <div className="tr-actions">
          {draft.id && <button type="button" onClick={() => {
            if (JSON.stringify(editing)!==JSON.stringify(opened.current)) return setProblem('This record changed in another tab. Reopen the application before deleting it.');
            if (confirm('Delete this application?') && replace(records.filter(item => item.id !== draft.id))) {
              dialog.current?.close(); setMessage('Application deleted.');
            }
          }}>Delete</button>}
          <button type="button" onClick={() => dialog.current?.close()}>Cancel</button>
          <button className="primary" type="submit">Save application</button>
        </div>
      </form>
    </dialog>
  </section>;
}
