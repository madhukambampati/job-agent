import { QuickLookup, batchLimit, readPostings } from './greenhouse-import';
import { greenhouseRequest } from './lib/greenhouse.mjs';
import { scoreResume } from './lib/scoring.mjs';
import SubmissionAccess from './submission-access';
import {Brand} from './brand';
import { resumeLabel, savedResumeLabel } from '../extension/resume-name.mjs';
import {approvedIntakeUrl} from './lib/partner-route.mjs';
import {formTarget} from './lib/employer-prefill.mjs';
import { locationSummary, portalName } from './lib/listing-display.mjs';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, FileText, LockKeyhole, Pause, Play, RefreshCw, SlidersHorizontal, Zap } from 'lucide-react';
import type { Version } from './apply';
import { countries, isExpired, roleOptions, safeHttps, sponsorshipLabels } from './lib/jobs.mjs';
import { localDateKey } from './lib/calendar.mjs';
import { readLocal, saveLocal } from './lib/local.mjs';
import { employmentOptions } from './lib/employment.mjs';
import { recordReview } from './lib/track-job.mjs';
import { isBlocked } from './lib/autopilot.mjs';
import { resumeWarning } from './lib/resume-warning.mjs';
import {ResumeDrop,ResumeSave} from './resume-start';
import {preferredResume,queueResume,queueResumeId} from './lib/resume-choice.mjs';
import {profileSuggestions} from './lib/profile-suggestions.mjs';
import { addToQueue, type Pending, activityLabels, buildBatch, currentAts, removeCaptured, completeSession, emptySession, readSession, resolvePick, storeSession,
  initial, incomingFilters, preferences, type Session, type Batch, type Board, type Card, type Filters, type PickedJob } from './lib/auto-session';
import './apply-page.css';
import './auto-apply.css';

type Props = {compact?:boolean, heading?:string, modes?:React.ReactNode, startFilters?:Record<string,unknown>, base:Version|null, setBase:(value:Version|null)=>void, versions:Version[], setVersions:(values:Version[])=>void};
import {guard, type validatePack} from './lib/records.mjs';
import {due, interval, QueueMatcherError, refreshWithRetry} from './lib/watch.mjs';
import DiscoveryFields from './discovery-fields';
const Apply = React.lazy(() => import('./apply'));
const options = (choices:readonly string[]) => choices.map(value => <option value={value} key={value}>{value[0].toUpperCase()+value.slice(1)}</option>);
const resumeError = 'Choose or paste a resume to prepare your applications.';
const zones = [...new Set(['UTC',...(Intl.supportedValuesOf?.('timeZone') ?? ['America/Toronto','America/Vancouver','Asia/Kolkata','Europe/London'])])];
const zoneName=(filter:Filters)=>filter.timeZone==='local' ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'Device time' : filter.timeZone;

function Targets({filters:f, update}:{filters:Filters, update:(next:Filters)=>void}) {
  const [permission,setPermission]=useState('');
  async function notify(on:boolean) {
    if (!on) {update({...f,notifications:false});return;}
    try {
      if ('Notification' in window && await Notification.requestPermission()==='granted') {
        setPermission('');update({...f,notifications:true});return;
      }
    } catch {}
    setPermission('Desktop notifications are unavailable. Check results here instead.');
  }
  const sinceInput = useRef<HTMLInputElement>(null);
  function datePosted(value:string) {
    if (value !== 'custom') return update({...f,days:value,since:''});
    update({...f,days:'',since:localDateKey()});
    // More filters may have been closed manually with other filters active.
    const details = sinceInput.current?.closest('details');
    if (details) details.open = true;
    requestAnimationFrame(() => sinceInput.current?.focus());
  }
  const field = (key:keyof Filters) => ({
    value:String(f[key]), onChange:(event:React.ChangeEvent<HTMLSelectElement|HTMLInputElement>) => {
      const value = event.target.value;
      update({...f,[key]:value,...(key === 'since' ? {days:''} : {})});
    }
  });
  return <section className="panel auto-targets">
    <h2><SlidersHorizontal size={19}/> Job preferences</h2>
    <div className="columns">
      <label>Job role<select aria-label="Job role" {...field('role')}><option value="">All roles</option>
        {roleOptions.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
      <label>Country<select aria-label="Country" {...field('country')}>{[...countries].map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
      <label>Keywords<input {...field('query')} maxLength={300} placeholder="Title or skill"/></label>
      <label>Date posted<select aria-label="Date posted" value={f.since ? 'custom' : f.days} onChange={e=>datePosted(e.target.value)}><option value="">Any time</option>
        <option value="1">Last 24 hours</option><option value="2">Last 48 hours</option><option value="3">Last 3 days</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option>
        <option value="custom">Custom date</option>
      </select></label>
      <label>Minimum match (%)<input type="number" min="0" max="100" required {...field('minMatch')}/></label>
      <label>Queue size<input type="number" min="1" max="10" required {...field('limit')}/></label>
    </div>
    <p className="muted">Up to 10 direct listings with descriptions. Choose 0% to include unscored jobs.</p>
    <div className="guardrails">
      <h3>Application limits</h3>
      <p>Counts tracked openings and applications, including unverified ones. Both limits reset at midnight on this device.</p>
      <div className="columns">
        <label>Daily limit<input type="number" min="1" max="50" required {...field('dailyCap')}/></label>
        <label>Per company per day<input type="number" min="1" max="10" required {...field('companyCap')}/></label>
      </div>
      <label className="check"><input type="checkbox" checked={f.pauseCompanies} onChange={e=>update({...f,pauseCompanies:e.target.checked})}/>Skip companies with an interview or offer in Tracker</label>
      <label className="check"><input type="checkbox" checked={f.pauseInterviews} onChange={e=>update({...f,pauseInterviews:e.target.checked})}/>Pause when an interview is scheduled</label>
      <label className="check"><input type="checkbox" checked={f.hourly} onChange={e=>update({...f,hourly:e.target.checked,backgroundChecks:e.target.checked && f.backgroundChecks})}/>Check hourly while this tab is visible</label>
      {f.hourly && <>
        <label className="check"><input type="checkbox" checked={f.backgroundChecks} onChange={e=>update({...f,backgroundChecks:e.target.checked})}/>Also check while this tab is in the background</label>
        <div className="columns">
          <label>Check from<input type="time" required {...field('from')}/></label>
          <label>Until<input type="time" required {...field('until')}/></label>
        </div>
        <label>Schedule time zone<select {...field('timeZone')}>
          <option value="local">Device · {zoneName({...f,timeZone:'local'})}</option>
          {options(zones)}
        </select></label>
        <p>Equal times allow all day. Hourly checks need this tab open and your device awake. Browsers can delay or suspend them.</p>
        <label className="check"><input type="checkbox" checked={f.notifications} onChange={e=>void notify(e.target.checked)}/>Show a local count notification after each check</label>
        {permission && <p role="status">{permission}</p>}
      </>}
    </div>
    <details open={!!(f.included||f.company||f.skills||f.mustInclude||f.mustExclude||f.sponsorship||f.excluded||f.type||f.level||f.workplace||f.industry||f.minSalary||f.location||f.since||f.relocation)}>
      <summary>More filters</summary>
      <div className="columns">
        <label>Employment type<select {...field('type')}><option value="">Any type</option>{options(employmentOptions)}</select></label>
        <label>Seniority<select {...field('level')}><option value="">Any level</option>{options(['entry','experienced','senior','leadership'])}</select></label>
        <label>Visa sponsorship<select {...field('sponsorship')}><option value="">Any status</option>
          {Object.entries(sponsorshipLabels).map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label>
        <label>Workplace<select {...field('workplace')}><option value="">Anywhere</option>{options(['remote','hybrid','onsite'])}<option value="flexible">Remote or hybrid</option></select></label>
        <label>Industry<input maxLength={100} {...field('industry')}/></label>
        <label>City or region<input maxLength={100} {...field('location')}/></label>
        <label>Company contains<input maxLength={100} {...field('company')}/></label>
        <label>All skills<input maxLength={500} placeholder="SQL, Python" {...field('skills')}/></label>
        <DiscoveryFields value={f} set={(key,value)=>update({...f,[key]:value,...(key==='currency'?{minSalary:'',maxSalary:''}:{})})}/>
        <label>Posted since<input ref={sinceInput} type="date" {...field('since')}/></label>
        <label className="check"><input type="checkbox" checked={f.relocation} onChange={e=>update({...f,relocation:e.target.checked})}/>Relocation assistance</label>
      </div>
      <p className="muted">Separate items with commas. Use exact company names below. Direct jobs that need descriptions appear separately.</p>
      <label>Include companies<input maxLength={500} {...field('included')}/></label>
      <label>Require all phrases<input maxLength={500} {...field('mustInclude')}/></label>
      <label>Exclude any phrase<input maxLength={500} {...field('mustExclude')}/></label>
      <label>Exclude companies<input maxLength={500} placeholder="Separate exact names with commas" {...field('excluded')}/></label>
    </details>
  </section>;
}

function Evidence({card}:{card:Card}) {
  const {job, evidence, gaps} = card;
  return <details className="proof">
    <summary>Why this match?</summary>
    <p>Estimated resume-to-job match score. Required criteria count 4 points, others 3 and preferred criteria 1. Repeated terms count once. Employers use their own criteria.</p>
    {card.reasons.map(reason=><p key={reason}>{reason}</p>)}
    {evidence.map(([skill,source,line]) => <div className="proof-point" key={skill}>
      <strong>{skill}</strong>
      <div className="columns"><blockquote><b>Job posting</b>{source}</blockquote>
        <blockquote><b>Your resume</b>{line}</blockquote></div>
    </div>)}
    {!evidence.length && <p>No matching evidence found in this resume.</p>}
    {!!gaps.length && <p><strong>Unverified in resume</strong> · {gaps.join(', ')}</p>}
    <p>Visa sponsorship · {sponsorshipLabels[job.sponsorship.status] || 'Unknown'}</p>
    {job.sponsorship.evidence && <blockquote>{job.sponsorship.evidence}</blockquote>}
    {locationSummary(job)!==job.location && <p>All locations · {job.location}</p>}
    <p>From {job.source}{job.descriptionTruncated && ' · excerpt only'}</p>
    <p className="excerpt">{job.description}</p>
  </details>;
}

function BoardMatches({boards,minimum,active,draft}:{boards:Batch['boards'], minimum:number, active:boolean, draft:(row:Board)=>void}) {
  if (!boards.checked) return null;
  return <section className="panel picked-jobs board-matches" aria-labelledby="board-title">
    <h2 id="board-title">Job board matches ({boards.matches.length})</h2>
    <p className="muted">These listings link to a job board, so they stay outside the queue and its limits. Prepare your documents here, then find the employer's application through the board.
      If you reach a Greenhouse, Lever or Ashby form, the desktop extension can fill it for your review.</p>
    {!boards.matches.length && <p>{boards.checked} checked. {boards.best===null ? 'None had comparable requirements.' : 'None reached '+minimum+'%. Best match · '+boards.best+'%.'}</p>}
    {boards.matches.map(row=><article key={row.job.id}>
      <div><h3>{row.job.title}</h3>
        <small>{row.job.company} · {locationSummary(row.job) || 'Check location'} · {row.score===null?'Unscored':row.score+'% match'}</small>
        {!!row.matched.length && <small>In your resume · {row.matched.slice(0,6).join(', ')}</small>}
        {!!row.gaps.length && <small>Check before applying · {row.gaps.slice(0,4).join(', ')}</small>}
      </div>
      <div className="actions">
        <button disabled={!active} onClick={()=>draft(row)}>Prepare documents <ArrowRight size={15}/></button>
        <a href={safeHttps(row.job.applyUrl)} target="_blank" rel="noopener noreferrer">View on {row.job.source}</a>
      </div>
    </article>)}
    {boards.near>0 && <p>{boards.near} more scored between {Math.max(0,minimum-10)}% and {minimum-1}%. Lower Minimum match in Edit preferences to see them.</p>}
    {boards.total>boards.matches.length && <p className="muted">Showing the best {boards.matches.length} of {boards.total}. See the rest in <a href="/jobs/">Find Jobs</a>.</p>}
  </section>;
}

type Lookup = {text:string, validUntil:number|null};
const pageSize=5;
function PendingDescriptions({rows,active,previewOnly,prepare,remove,checkable,check}:{
  rows:Pending[], active:boolean, previewOnly:boolean, checkable:number, check:()=>void,
  prepare:(row:Pending,lookup?:Lookup)=>void, remove:(row:Pending)=>void
}) {
  const [offset,setOffset]=useState(0);
  const heading=useRef<HTMLHeadingElement>(null);
  const start=Math.min(offset,Math.floor((rows.length-1)/pageSize)*pageSize);
  const end=Math.min(rows.length,start+pageSize);
  function turn(by:number) {
    setOffset(start+by);
    heading.current?.focus();
  }
  return <section className="panel picked-jobs pending-descriptions" aria-labelledby="missing-title">
    <h2 id="missing-title" ref={heading} tabIndex={-1}>Direct jobs awaiting descriptions ({rows.length})</h2>
    <p className="muted">These listings fit the filters we can check. They have no score and do not count as eligible.
      Choose one for individual review outside the automatic match threshold. {previewOnly
        ? 'In preview mode you can paste a description to try drafting locally.'
        : 'Use an available lookup, read a posting with the desktop extension or paste the description.'}</p>
    {!previewOnly && checkable>0 && <div className="batch-lookup">
      <button className="primary" disabled={!active} aria-describedby="batch-disclosure" onClick={event=>{if(event.isTrusted)check();}}>
        Check {Math.min(checkable,batchLimit)} Greenhouse {Math.min(checkable,batchLimit)===1?'description':'descriptions'}</button>
      <small id="batch-disclosure">Closest titles first. Greenhouse sees each job request, site origin, IP and browser details. Your resume stays here and scores each job on this device. Lever and Ashby need the desktop extension or a pasted description.</small>
    </div>}
    {rows.slice(start,end).map(row=><article key={row.id}>
      <div><h3>{row.title}</h3>
        <small>{row.company} · {locationSummary(row) || 'Check location'} · {portalName(row.applyUrl)} · Document review</small>
      </div>
      <div className="actions">
        <button disabled={!active} onClick={()=>prepare(row)}>Prepare application <ArrowRight size={15}/></button>
        <button disabled={!active} onClick={()=>remove(row)}>Hide this job</button>
      </div>
      {active && !previewOnly && <QuickLookup job={row} receive={(text,validUntil)=>prepare(row,{text,validUntil})}/>}
    </article>)}
    {rows.length>pageSize && <div className="actions">
      <button disabled={!start} onClick={()=>turn(-pageSize)}>Previous jobs</button>
      <span aria-live="polite">{start+1}–{end} of {rows.length}</span>
      <button disabled={end===rows.length} onClick={()=>turn(pageSize)}>Next jobs</button>
    </div>}
  </section>;
}

// Previews expose exactly the in-memory draft, never a newly generated version.
// The full review sheet still owns validation, edits and any employer handoff.
function DraftPreview({label,text}:{label:string,text:string}) {
  return <li>
    <details>
      <summary><CheckCircle2 aria-hidden size={24}/>{label}<span>Preview</span><span>Close</span></summary>
      <pre tabIndex={0}>{text}</pre>
    </details>
  </li>;
}

function QueueDetail({card,changed,paused,working,previewOnly,oneTime,review,view,finish}:{
  card:Card, changed:boolean, paused:boolean, working:boolean, previewOnly:boolean, oneTime:boolean,
  review:()=>void, view:()=>void, finish:(action:'skipped'|'removed')=>void
}) {
  const {job,draft}=card;
  const approved=!!approvedIntakeUrl(job);
  return <article id="queue-detail" className="panel auto-card queue-detail" aria-labelledby="queue-job">
    <div className="auto-line">
      <Brand company={job.company}/>
      <div>
        <h3 id="queue-job" tabIndex={-1}>{job.title}</h3>
        <p>{job.company} · {locationSummary(job) || 'Check location'}</p>
      </div>
      <strong className="auto-score" aria-label={card.score===null?'Unscored':'Estimated resume match '+card.score+'%'}>
        {card.score===null?'Unscored':card.score+'% match'}
      </strong>
    </div>
    <p className="muted">{job.source} · {approved?'Approved employer · Review required':portalName(job.applyUrl)+' · Document review'}</p>
    <ol className="queue-checklist">
      <li><CheckCircle2 aria-hidden size={24}/>Job fit checked</li>
      <DraftPreview label={changed?'Resume tailored':'Resume prepared'} text={draft.resumeText}/>
      <DraftPreview label="Cover letter drafted" text={draft.letterText}/>
      <li className="queue-current" aria-current="step">{paused?'Queue paused':previewOnly?'Your preview':'Review documents and answers'}</li>
      {!previewOnly && <li className="queue-next"><LockKeyhole aria-hidden size={19}/>{approved?'Authorize the handoff':'Submit on the employer’s site'}</li>}
    </ol>
    <p className="auto-skills">{card.matched.length ? 'In your resume · '+card.matched.slice(0,6).join(', ') : 'Check the role requirements manually.'}</p>
    {!!card.gaps.length && <p className="muted">Check before applying · {card.gaps.slice(0,5).join(', ')}</p>}
    <Evidence card={card}/>
    <div className="queue-review">
      {paused && !working ? <button className="primary" onClick={view}>View prepared documents</button>
        : <button className="primary" disabled={paused||working} onClick={review}>
          {previewOnly?'Preview drafts':'Review application'} <ArrowRight size={19}/>
        </button>}
      <div className="actions">
        <small><LockKeyhole size={15}/> {previewOnly?'Preview only':'Nothing sent from this draft'}</small>
        {!oneTime && <>
          <button disabled={paused||working} onClick={()=>finish('skipped')}>Skip</button>
          <button disabled={paused||working} onClick={()=>finish('removed')}>Remove</button>
        </>}
      </div>
    </div>
  </article>;
}

export default function AutoApply({heading,modes,base,setBase,versions,setVersions,startFilters,compact=false}:Props) {
  const [incoming,setIncoming] = useState(()=>startFilters?preferences(startFilters):incomingFilters());
  const [session,setSession] = useState<Session|null>(readSession);
  const [suggestions]=useState(profileSuggestions);
  const [filters,setFilters] = useState<Filters>(()=>session?.filters ?? incoming ??
    preferences(Object.assign({},...suggestions.map(group=>group.options[0].fields))));
  const [resume,setResume] = useState<Version>(()=>queueResume(versions,filters.resumeId,base));
  const activeResume=useRef(resume);
  activeResume.current=resume;
  const fileRequest=useRef(0);
  const documentWarning = React.useMemo(()=>resumeWarning(resume.text),[resume.text]);
  const [batch,setBatch] = useState<Batch|null>(null);
  const [review,setReview] = useState<Card|null>(null);
  const [manual,setManual]=useState<{job:any,at:number,country:string,base:Version|null,pickedDescription?:string,pickedUntil?:number}|null>(null);
  const [paused,setPaused] = useState(!!session?.checkedAt);
  const [reading,setReading] = useState(false);
  const [selectedId,setSelectedId]=useState('');
  const [working,setWorking] = useState(false);
  const [warning,setWarning] = useState('');
  const [problem,setProblem] = useState('');
  const [retry,setRetry] = useState(1);
  const [boardJob,setBoardJob]=useState<any>(null);
  const [checking,setChecking]=useState<{done:number,total:number}|null>(null);
  const [checkedIds,setCheckedIds]=useState<string[]>([]);
  const [fileError,setFileError]=useState('');
  const request = useRef<AbortController|null>(null);
  const quota=(company='')=>guard(readLocal('tracker',[]),filters,new Date(),company);
  const complete = !!session && completeSession(session);
  const setup = !batch && !complete;
  const ready = complete ? [] : batch?.cards ?? [];
  const selected=ready.find(card=>card.job.id===selectedId) ?? ready[0];
  const bestBelow = batch?.bestBelow;
  const oneTime = !!batch && batch.minimum < Number(filters.minMatch);
  const previewOnly = filters.dryRun || oneTime;
  const revision=useRef(session?.revision);
  const ownsQueue=useRef(false);
  const conflict = () => readSession()?.revision !== revision.current;
  const otherTab = 'Your queue changed in another tab. Reload before continuing.';
  const picks=session?.picks??[];
  const picksPaused=!!batch && paused;

  function persist(next:Session,action:keyof typeof activityLabels,subject='') {
    if (conflict()) { setProblem(otherTab); setPaused(true); return false; }
    const keepActive=ownsQueue.current || action==='checked' || action==='preview';
    const changed=storeSession(keepActive?next:{...next,activeUntil:0},action,subject);
    if (!changed) {
      setProblem('Local storage is unavailable or full. Use One job to prepare a single application.'); return false;
    }
    revision.current=changed.revision;
    setSession(changed);
    return true;
  }
  function settings() {
    if (filters.minSalary && filters.maxSalary && Number(filters.minSalary)>Number(filters.maxSalary)) {
      setProblem('Maximum pay must be at least the minimum.');return null;
    }
    return preferences({...filters,currency:filters.currency.toUpperCase(),resumeId:queueResumeId(versions,resume)});
  }
  function saveSettings() {
    const next=settings();
    if (!next) return;
    const changed={...(session??emptySession()),filters:next,activeUntil:0};
    if (persist(changed,'saved')) {if (!session) setIncoming(null);setFilters(next);setWarning('Preferences saved in this browser.');setProblem('');}
  }
  async function scan(previewClosest = false) {
    if (working || reading || complete || review || manual || request.current) return;
    if (!resume.text.trim()) return setProblem(resumeError);
    if (resume.text.length>100000 || resume.text.split(/\r\n?|\n/).length>2000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069\ufffe\uffff\p{Cs}]/u.test(resume.text))
      return setProblem('Use plain text with at most 100,000 characters and 2,000 lines. Remove unsupported control characters.');
    if (conflict()) return setProblem(otherTab);
    const {reason}=quota();
    if(reason){pause();return setProblem(reason);}
    const config=settings();
    if (!config) return;
    // A lower floor applies to one explicitly requested preview. Never
    // write it to preferences or use it on a refresh, schedule or restart.
    const lower = previewClosest ? bestBelow?.score : undefined;
    if (previewClosest && (paused || lower==null || lower<=0 || lower>=Number(config.minMatch))) return;
    const criteria = lower ? {...config,minMatch:String(lower),dryRun:true} : config;
    if (session && Number(config.limit)<=session.opened.length+session.skipped.length)
      return setProblem('Increase queue size or clear this queue to start a new one.');
    setRetry(1);
    const next = session ?? emptySession(config);
    const current = new AbortController();
    request.current = current;
    const timer = window.setTimeout(()=>current.abort(),60_000);
    setWorking(true); setProblem(''); setWarning('');
    try {
      const result:Batch = await refreshWithRetry(()=>buildBatch(criteria,resume.text,next,current.signal),current.signal,setRetry);
      if (current !== request.current) return;
      current.signal.throwIfAborted();
      if (quota().reason) {pause();setProblem(quota().reason);return;}
      // Temporary preview cards stay in memory. Never count them as pending
      // in the dashboard, notifications or the next scheduled check.
      const waiting=previewClosest ? [] : result.cards.map(card=>card.job.id);
      if (!persist({...next,filters:config,waiting,activeUntil:Date.now()+90000,checkedAt:result.scannedAt},
        criteria.dryRun?'preview':'checked',result.checked+' checked · '+result.cards.length+' drafts ready')) return;
      ownsQueue.current=true;
      if (!session) setIncoming(null);
      setFilters(config); setBatch(result); setPaused(false);setCheckedIds([]);
      setBase(resume);
      if(!previewClosest && config.hourly && config.notifications && 'Notification' in window && Notification.permission==='granted') {
        try {new Notification('AspirantsForYou review queue',{body:result.cards.length+' ready for review · '+result.checked+' listings checked in detail',tag:'careerkit-summary'});}
        catch {setWarning('This device could not show a notification. Check the queue here.');}
      }
      if (!batch || previewClosest) requestAnimationFrame(()=>document.querySelector<HTMLElement>('.auto-banner')?.focus());
      if (!result.cards.length && !result.bestBelow && !result.pending.length && !result.boards.matches.length) setWarning(result.below > 0
        ? 'The checked descriptions had no scorable requirements. Open a listing in Jobs to review it manually.'
        : !result.checked && result.external
            ? 'No direct openings fit these filters. You can still prepare documents for external listings in Jobs.'
            : 'No eligible matches in the checked listings. Adjust your filters or refresh later.');
    } catch (error) {
      if (request.current === current) {
        setPaused(true);
        persist({...next,filters:config,activeUntil:0},'failed');
        setProblem(error instanceof QueueMatcherError ? error.message :
          'Could not refresh the review queue. Check your connection and try again. No applications were sent.');
      }
    } finally {
      window.clearTimeout(timer);
      if (request.current === current) { request.current = null; setWorking(false); }
    }
  }
  function cancelCheck() {
    request.current?.abort(); request.current=null;
    ownsQueue.current=false;
    setWorking(false); setPaused(true);
  }
  function pause() {
    cancelCheck();
    const active=readSession();
    if (active && !conflict() && active.activeUntil) persist({...active,activeUntil:0},'paused');
  }
  // The active indicator is leased to this mounted page. A crash leaves
  // the queue resumable, without keeping the dashboard active indefinitely.
  useEffect(()=>{
    if (!batch || paused || complete) return;
    const timer=window.setInterval(()=>{
      const active=readSession();
      if (!active || active.revision!==revision.current || !active.activeUntil) {cancelCheck();return;}
      if (!saveLocal('autopilot',{...active,activeUntil:Date.now()+90000})) {
        cancelCheck();setProblem('Storage unavailable. Check your browser settings before continuing.');
      }
    },45000);
    return ()=>clearInterval(timer);
  },[batch,paused,complete]);
  useEffect(() => {
    function sync(e:StorageEvent) {
      if(e.key==='careerkit:tracker') {
        const reason=guard(readLocal('tracker',[]),readSession()?.filters).reason;
        if(reason){pause(); setProblem(reason);}
      }
      if (e.key==='careerkit:resumes' || e.key==='careerkit:defaultResumeId') {
        const stored:Version[]=readLocal('resumes',[]);
        setVersions(stored);
        const selected=activeResume.current;
        // A different tab saving a new default cannot discard temporary
        // text or interrupt a queue using an unchanged version.
        if (!selected.id) {
          if (!selected.text) {
            const next=queueResume(stored,readSession()?.filters.resumeId,preferredResume(stored));
            if (next.id) {setResume(next);setBase(next);}
          }
          return;
        }
        if (stored.some(item=>item.id===selected.id && item.text===selected.text && item.name===selected.name)) return;
      }
      if (!e.key || e.key === 'careerkit:autopilot' || e.key === 'careerkit:resumes' || e.key==='careerkit:defaultResumeId') {
        const current=readSession();
        if (e.key==='careerkit:autopilot' && current && current.revision===revision.current) {
          // A heartbeat renews another tab's activity without resetting
          // this tab's filter edits or claiming ownership of the queue.
          if (!ownsQueue.current) setSession(current);
          return;
        }
        cancelCheck(); setReview(null);setManual(null);setBatch(null);
        revision.current=current?.revision;
        setSession(current);
        setFilters(current?.filters??initial);
        if (e.key!=='careerkit:autopilot') {
          if (!e.key) {setVersions([]);fileRequest.current++;setReading(false);}
          setResume({id:'',name:'',text:''});setBase(null);
          setProblem('This resume changed in another tab. Check the current version before continuing.');
        } else setWarning(current?'Queue updated in another tab. Recheck before reviewing.':'Queue stopped in another tab.');
      }
    }
    function release() {
      fileRequest.current++;
      request.current?.abort();request.current=null;
      if (!ownsQueue.current) return;
      ownsQueue.current=false;
      const current=readSession();
      if (current && current.revision===revision.current && current.activeUntil) storeSession({...current,activeUntil:0},'paused');
    }
    window.addEventListener('pagehide',release);
    window.addEventListener('storage',sync);
    return () => { release(); window.removeEventListener('storage',sync); window.removeEventListener('pagehide',release); };
  },[]);
  useEffect(()=>{
    if (!compact) return;
    // Never pop open an employer sheet over a different workflow.
    fileRequest.current++;setReading(false);
    if (request.current) pause();
    setReview(null);setManual(null);
  },[compact]);
  useEffect(()=>{
    if (ownsQueue.current || !session?.activeUntil) return;
    const delay=session.activeUntil-Date.now();
    if (delay<=0) return;
    const timer=window.setTimeout(()=>{
      const latest=readSession();
      if (!ownsQueue.current && latest?.revision===revision.current) setSession(latest);
    },Math.min(91_000,delay+10));
    return ()=>clearTimeout(timer);
  },[session]);
  useEffect(() => {
    if (!batch || !filters.hourly || paused || working || complete || review || manual) return;
    const check = () => {
      if (((!compact && !document.hidden) || filters.backgroundChecks) && navigator.onLine && due(filters,batch.scannedAt)) void scan();
    };
    const timer = window.setInterval(check,60_000);
    document.addEventListener('visibilitychange',check);
    window.addEventListener('online',check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange',check);
      window.removeEventListener('online',check);
    };
  },[batch,paused,working,complete,review,manual,filters,compact]);
  function chooseResume(next:Version) {
    setFileError('');
    setResume(next);
    setBase(next.text ? next : null);
  }
  function chooseDefault(next:Version,items:Version[]) {
    setVersions(items);
    chooseResume(next);
    // Follow this default when the saved queue is reloaded. Do not persist
    // unrelated unsaved filter edits or launch any additional check here.
    if (session?.filters.resumeId) persist({...session,filters:{...session.filters,resumeId:''}},'saved');
  }
  async function importFile(file?:File) {
    if (!file) return;
    const token=++fileRequest.current;
    setReading(true); setFileError(''); setProblem('');
    try {
      const {extractResume}=await import('./lib/documents').catch(()=>{
        throw new Error('The local resume reader could not load. Refresh to try again.');
      });
      const text=await extractResume(file);
      if (token===fileRequest.current) chooseResume({id:'',name:resumeLabel(file.name).slice(0,80),text});
    }
    catch (error) { setFileError((error instanceof Error ? error.message : 'Unable to read this resume.')+' No changes made. Paste the text below or choose another file.'); }
    finally { setReading(false); }
  }
  function reset(clear:boolean) {
    if (conflict()) { setProblem(otherTab); return; }
    if (clear && !confirm('Clear this queue, hand-picked jobs, preferences and activity? Tracker and saved resumes stay here.')) return;
    cancelCheck();
    try { localStorage.removeItem('careerkit:autopilot'); }
    catch { setProblem('This browser blocked clearing the queue.'); return; }
    removeCaptured();
    revision.current=undefined;
    window.dispatchEvent(new Event('careerkit:queue'));
    setSelectedId('');setSession(null); setBatch(null); setReview(null);setManual(null); setProblem(''); setWarning(''); setPaused(false);
    if (clear) setFilters(incoming ?? initial);
    setIncoming(null);
    window.scrollTo(0,0);
  }
  function edit() {
    if (!session) return;
    const next=complete ? {...emptySession(filters),picks,history:session.history} : {...session,activeUntil:0};
    if (!persist(next,'edited')) return;
    cancelCheck();setBatch(null);setProblem('');setWarning('');
  }
  function hidePending(row:Pending) {
    if (!session || !batch || paused || working || complete) return;
    if (session.removed.length>=100) return setProblem('Clear the queue to reset the list of 100 hidden jobs.');
    if (persist({...session,removed:[...session.removed,row.id]},'removed',row.title+' · '+row.company))
      setBatch({...batch,pending:batch.pending.filter(item=>item.id!==row.id)});
  }
  function capture(job:any,country:string,text:string,deadline:number|null) {
    const fail=(message:string)=>({ok:false,message});
    if (!session || conflict()) return fail(otherTab);
    if (previewOnly || batch && (paused || !ownsQueue.current)) return fail('Resume the queue before adding a description.');
    const reason=quota(job.company).reason;
    if (reason) return fail(reason);
    const words=text.normalize('NFKC').toLowerCase().replace(/\s+/g,' ');
    if (filters.mustExclude.normalize('NFKC').toLowerCase().split(',').some(term=>term.trim() && words.includes(term.trim())))
      return fail('This description contains an excluded phrase. Review your filters before adding it.');
    const result=addToQueue(job,country,text,deadline,ownsQueue.current?revision.current:undefined);
    if (result.ok) {
      const updated=readSession();
      if (!updated) return fail('Unable to recheck the saved queue. Reload before continuing.');
      revision.current=updated.revision;
      setSession(updated);
      if (batch) setBatch({...batch,pending:batch.pending.filter(item=>item.id!==job.id)});
    }
    return result;
  }
  // Listings already tried stay out of the next check until the queue is
  // refreshed. Text below the minimum match is not kept.
  const checkable=(batch?.pending??[]).filter(row=>!checkedIds.includes(row.id) && !!greenhouseRequest(row));
  async function checkDescriptions() {
    if (!batch || !session || !ownsQueue.current || paused || complete || previewOnly || request.current || working || manual || review) return;
    if (conflict()) return setProblem(otherTab);
    if (Date.now()-batch.scannedAt>=interval) return setProblem('Refresh the queue before checking descriptions.');
    const room=10-(readSession()?.picks.length??0);
    if (room<=0) return setProblem('Review or remove a hand-picked job first. You can keep up to 10.');
    const current=new AbortController();
    request.current=current;
    const rows=checkable.slice(0,Math.min(batchLimit,room));
    let tried=0;
    const low:{title:string,company:string,score:number}[]=[];
    let added=0, unscored=0;
    setChecking({done:0,total:rows.length});setProblem('');setWarning('');
    try {
      const result=await readPostings(rows,current.signal,(row,text,deadline)=>{
        const {score}=scoreResume(resume.text,text,row.title);
        if (score===null) {unscored++;return '';}
        if (score<Number(filters.minMatch)) {low.push({title:row.title,company:row.company,score});return '';}
        const words=text.normalize('NFKC').toLowerCase().replace(/\s+/g,' ');
        if (filters.mustExclude.normalize('NFKC').toLowerCase().split(',').some(term=>term.trim() && words.includes(term.trim()))) return '';
        const saved=addToQueue(row,filters.country,text,deadline,revision.current);
        if (!saved.ok) return saved.message;
        const updated=readSession();
        if (!updated) return 'Unable to recheck the saved queue. Reload before continuing.';
        revision.current=updated.revision;
        setSession(updated);added++;
        return '';
      },done=>{tried=done;setChecking({done,total:rows.length});});
      if (current!==request.current) return;
      setCheckedIds(previous=>[...previous,...rows.slice(0,tried).map(row=>row.id)]);
      const kept=new Set(readSession()?.picks.map(pick=>pick.id));
      setBatch(value=>value && {...value,pending:value.pending.filter(row=>!kept.has(row.id))});
      const best=low.sort((a,b)=>b.score-a.score)[0];
      setWarning(result.read+' read · '+added+' added to Hand-picked jobs · '+low.length+' below '+filters.minMatch+'%'+
        (unscored ? ' · '+unscored+' without comparable requirements' : '')+(result.failed ? ' · '+result.failed+' unavailable' : '')+'.'+
        (!added && best ? ' Best checked · '+best.score+'% '+best.title+' at '+best.company+'.' : '')+
        (result.stopped ? ' '+result.stopped : ''));
    } finally {
      setChecking(null);
      if (request.current===current) request.current=null;
    }
  }
  function openPending(row:Pending,lookup?:Lookup) {
    if (!batch || !ownsQueue.current || paused || complete || (lookup && previewOnly) ||
      !batch.pending.includes(row) || !currentAts(row) || Date.now()-batch.scannedAt>=interval)
      return setProblem('Refresh the queue before preparing this job.');
    const {id,title,company}=row;
    void preparePick({id,title,company,country:filters.country},row,lookup);
  }
  async function preparePick(pick:PickedJob,row?:Pending,lookup?:Lookup) {
    if (!session || request.current || working || reading || manual || review || picksPaused) return;
    if (conflict()) return setProblem(otherTab);
    const reason=quota(pick.company).reason;
    if (reason) return setProblem(reason);
    const current=new AbortController();
    const timer=window.setTimeout(()=>current.abort(),60000);
    request.current=current;
    setWorking(true);setRetry(1);setProblem('');setWarning('');
    try {
      const selected=await refreshWithRetry(()=>resolvePick(pick,current.signal,row?{row,filters,resume:resume.text}:undefined),current.signal,setRetry);
      current.signal.throwIfAborted();
      if (current!==request.current) return;
      if (conflict()) return setProblem(otherTab);
      if (!selected && row) return setProblem('This listing changed or is no longer available. Refresh the queue.');
      if (!selected) {
        removeCaptured(pick);
        persist(session,'expired',pick.title+' · '+pick.company);
        return setProblem('This posting or its saved description changed, expired or is missing from this tab. Remove it and check Jobs for an updated listing.');
      }
      if (isBlocked(selected.job,readLocal('tracker',[]))) return setProblem('This job is already in Tracker.');
      const blocked=quota(selected.job.company).reason;
      if (blocked) return setProblem(blocked);
      if (row && !ownsQueue.current) return;
      if (lookup) {
        const result=capture(selected.job,pick.country,lookup.text,lookup.validUntil);
        if (!result.ok) return setProblem(result.message);
      }
      setManual({...selected,country:pick.country,at:Date.now(),base:resume.text ? resume : null,
        ...(lookup?{pickedDescription:lookup.text,pickedUntil:lookup.validUntil??undefined}:{})});
    } catch {
      if (request.current===current) {
        setProblem('Unable to verify this listing. Please check your connection and try again.');
        pause();
      }
    } finally {
      clearTimeout(timer);
      if (request.current===current) {request.current=null;setWorking(false);}
    }
  }
  function finishPick(score:number|null,pack:ReturnType<typeof validatePack>) {
    if (!session || !manual || conflict()) return otherTab;
    const {job,at}=manual;
    if (previewOnly || picksPaused || !pack || !currentAts(job) || pack.sourceUrl!==job.applyUrl || (manual.pickedUntil??Infinity)<=Date.now() || Date.now()-at>=interval) return 'Close this draft and recheck the listing before continuing.';
    const reason=quota(job.company).reason;
    if (reason) return reason;
    if (isBlocked(job,readLocal('tracker',[]))) return 'This job is already in Tracker.';
    if (recordReview(job,manual.base?.name??'',score,pack)!=='added') return 'Could not save this review. Check Tracker and browser storage.';
    if (!persist({...session,manualOpened:session.manualOpened+1,picks:picks.filter(item=>item.id!==job.id)},'opened',job.title+' · '+job.company))
      return 'Saved in Tracker. Check that record before continuing.';
    const removed=picks.find(item=>item.id===job.id);
    if (removed) removeCaptured(removed);
    if (batch) setBatch({...batch,pending:batch.pending.filter(item=>item.id!==job.id)});
    return '';
  }
  function finish(card:Card,action:'opened'|'skipped'|'removed',score:number|null=null,pack?:ReturnType<typeof validatePack>) {
    if (!session || !batch || complete || paused || working || conflict() || !session.waiting.includes(card.job.id)) return otherTab;
    if (action==='removed' && session.removed.length>=100) return 'Clear the queue to reset the list of 100 removed jobs.';
    if (action === 'opened') {
      if (!currentAts(card.job) || Date.now()-batch.scannedAt>=interval) return 'Close this draft and refresh the queue to recheck the listing.';
      if (isBlocked(card.job,readLocal('tracker',[]))) return 'This job is already in Tracker. Check its status before continuing.';
      const {reason}=quota(card.job.company);
      if(reason || !pack || pack.sourceUrl!==card.job.applyUrl || previewOnly) return reason || 'Review this pack before continuing.';
      const outcome = recordReview(card.job,resume.name,score,pack);
      if (outcome !== 'added') return 'Could not add this job. Check Tracker for an existing record and verify browser storage.';
    }
    const remaining = ready.filter(item=>item.job.id!==card.job.id);
    const done=action!=='removed' && session.opened.length+session.skipped.length+1>=Number(session.filters.limit);
    if (!persist({...session,activeUntil:done?0:session.activeUntil,waiting:remaining.map(item=>item.job.id),[action]:[...session[action],card.job.id]},action,
      card.job.title+' · '+card.job.company)) return 'Could not update the queue. Check Tracker before continuing.';
    setBatch({...batch,cards:remaining}); setWarning(action==='removed'?'Removed for this queue. Refresh to fill the open slot.':'');
    return '';
  }
  const limits=quota();
  const elsewhere=!ownsQueue.current && !batch && (session?.activeUntil??0)>Date.now();
  const state=working?'Checking':complete?'Complete':!session?.checkedAt?'Off':elsewhere?'Active in another tab':paused?'Paused':'Active';
  function reviewCard(card:Card) {
    if (!batch) return;
    if (conflict()) return setProblem(otherTab);
    if (!currentAts(card.job) || Date.now()-batch.scannedAt>=interval || isBlocked(card.job,readLocal('tracker',[])))
      return setProblem('This listing needs rechecking or is already in Tracker. Refresh the queue.');
    const {reason}=quota(card.job.company);
    if (reason) return setProblem(reason);
    setReview(card);
  }
  function draftBoard({job}:Board) {
    if (!batch || paused || working || review || manual || previewOnly) return;
    if (isExpired(job) || Date.now()-batch.scannedAt>=interval) return setProblem('Refresh the queue before preparing this job.');
    if (isBlocked(job,readLocal('tracker',[]))) return setProblem('This job is already in Tracker.');
    setProblem('');setBoardJob(job);
  }
  function closeBoard() {
    const job=boardJob;
    setBoardJob(null);
    // A tracked application leaves the list. Its record is in Tracker.
    if (job && isBlocked(job,readLocal('tracker',[]))) setBatch(value=>value && {...value,
      boards:{...value.boards,total:value.boards.total-1,matches:value.boards.matches.filter(row=>row.job.id!==job.id)}});
  }
  function closeReview() {
    const handedOff=!!review && !!session?.opened.includes(review.job.id);
    setReview(null);setManual(null);
    const {reason}=quota();
    if(reason){pause();setProblem(reason);return;}
    // Continue with the next draft only after a completed handoff. Closing a
    // draft without using it returns to the list.
    if (handedOff && ready.length && !paused && !complete && !working && !previewOnly) reviewCard(ready[0]);
  }
  if (compact) return batch && !complete && !paused ? <div className="pilot-summary">
    <span>Queue open · {ready.length} ready. Starting another application or changing your resume pauses the queue.</span>
    <button onClick={pause}>Pause queue</button>
  </div> : null;
  return <section className="autopilot">
    {heading && <div className="sky-banner compact apply-banner">
      <h1>{setup?heading:complete?<>Queue complete.</>:paused?<>Queue paused.</>:
        selected?<>Ready for {previewOnly?'preview.':'review.'}</>:<>No drafts yet.</>}</h1>
      <p>{previewOnly?'Preview drafts on this device without sharing them.':
        complete?'Keep your application outcomes up to date in Tracker.':
        selected?'You decide what to share with each employer.':
        setup?'Find matches and prepare drafts on this device.':
        batch?.pending.length?'Review the direct listings that still need job descriptions.':
        batch?.boards.matches.length?'See job board matches below or try different filters.':
        'Adjust the filters or check again later.'}</p>
    </div>}
    <div className="pilot-summary">
      {modes}
      <div><strong className={'pilot-state'+(state==='Active'?' running':'')}><Zap size={15}/> {state}</strong>
        <span>{oneTime?'One-time preview':filters.dryRun?'Dry run':'Review first'}</span></div>
      <span>{limits.used} of {limits.cap} today · {picks.length+(session?.waiting.length??0)} queued</span>
    </div>

    {!!picks.length && <section className="panel picked-jobs">
      <h2>Hand-picked jobs ({picks.length})</h2>
      <p className="muted">Prepare these individually regardless of the automatic match threshold. Your daily limits still apply.</p>
      {picks.map(pick=><article key={pick.id}>
        <div><h3>{pick.title}</h3><small>{pick.company} · {countries.get(pick.country)}{pick.capture?' · Requires the original tab':''}</small></div>
        <div className="actions">
          <button type="button" disabled={working||reading||picksPaused} onClick={()=>void preparePick(pick)}>Prepare <ArrowRight size={15}/></button>
          <button type="button" disabled={working} onClick={()=>{if(session && persist({...session,picks:picks.filter(item=>item.id!==pick.id)},
            'removed',pick.title+' · '+pick.company)) removeCaptured(pick);}}>Remove</button>
        </div>
      </article>)}
    </section>}
    {incoming && session && setup && <div className="notice">
      Your saved queue uses its own filters. You can switch to your Find Jobs search and keep your picks, limits and schedule.
      <div className="actions"><button disabled={working||reading} onClick={()=>{
        const {limit,dailyCap,companyCap,pauseInterviews,hourly,backgroundChecks,notifications,from,until,timeZone,dryRun,included,mustInclude}=filters;
        setFilters({...incoming,limit,dailyCap,companyCap,pauseInterviews,hourly,backgroundChecks,notifications,from,until,timeZone,dryRun,
          included,mustInclude,resumeId:queueResumeId(versions,resume),
          excluded:incoming.excluded||filters.excluded,mustExclude:incoming.mustExclude||filters.mustExclude});
        setIncoming(null);
        setWarning('Check the new filters and resume before starting. Your hand-picked jobs stay in this queue.');
      }}>Use Find Jobs filters</button>
      <button disabled={working||reading} onClick={()=>setIncoming(null)}>Keep saved filters</button></div>
    </div>}
    {setup && <form onSubmit={e=>{e.preventDefault(); void scan();}} autoComplete="off">
      {!!session?.checkedAt && <p className="notice">{elsewhere
        ? 'This queue is active in another tab. Continuing here pauses that check.'
        : 'Queue paused.'} {session.waiting.length} waiting at last check. Continue to recheck availability and rebuild drafts. {!resume.text && 'Add an unsaved resume again or choose a saved version.'}</p>}
      {!incoming && !session && !!suggestions.length && <details className="rs-suggestions">
        <summary>Starting with your first profile preferences</summary>
        <p>Choose another preference or edit any filter below. Only a new queue starts with your profile.</p>
        {suggestions.map(group=><div key={group.title}>
          <strong>{group.title}</strong>
          {group.options.map(({label,fields})=><button type="button" key={label} disabled={working||reading}
            aria-pressed={Object.entries(fields).every(([key,value])=>filters[key]===value)}
            onClick={()=>setFilters(previous=>({...previous,...fields}))}>{label}</button>)}
        </div>)}
      </details>}
      <fieldset disabled={working||reading} className="auto-grid">
        <Targets filters={filters} update={setFilters}/>
        <section className="panel auto-resume">
          <h2><FileText size={19}/> Your resume</h2>
          {!!versions.length && <label>Saved resume<select value={resume.id} onChange={e => chooseResume(versions.find(v=>v.id===e.target.value)??{id:'',name:'',text:''})}>
            <option value="">Use another resume</option>{versions.map(v=><option value={v.id} key={v.id}>{savedResumeLabel(v,versions)}</option>)}</select></label>}
          <ResumeDrop label="Import PDF, DOCX or TXT" disabled={reading||working} onFile={file=>void importFile(file)}/>
          {fileError && <p role="alert">{fileError}</p>}
          {documentWarning && <p role="status" className="notice">{documentWarning}</p>}
          <label>Resume for review queue<textarea rows={4} maxLength={100000} value={resume.text} disabled={reading||working}
            onChange={e=>chooseResume({id:'',name:'',text:e.target.value})} placeholder="Paste your standard resume here"/></label>
          <ResumeSave base={resume} versions={versions} disabled={reading||working} onSaved={chooseDefault}/>
          <label>Run mode<select value={filters.dryRun?'dry':'review'} onChange={e=>setFilters({...filters,dryRun:e.target.value==='dry'})}>
            <option value="review">Review first</option><option value="dry">Dry run · Preview only</option>
          </select></label>
          <p className="muted">{filters.dryRun?'Try matching and drafting without opening a form, sharing or updating Tracker.':'You approve the documents before handoff. Starting this queue never sends an application.'}</p>
          <p><strong>Queue plan</strong> · {filters.minMatch}% minimum match · up to {filters.limit} drafts per batch · {filters.dailyCap} daily limit · {filters.companyCap} per company
            {filters.hourly?' · Hourly, '+filters.from+'–'+filters.until+' ('+filters.timeZone+')':' · On demand'}
            {filters.pauseCompanies?' · Interview and offer companies skipped':''}</p>
          <p className="muted"><LockKeyhole size={14}/> This queue prepares drafts only. Review a job to continue to its form. Saving in Tracker does not submit. Leaving this page stops checks.</p>
          <div className="actions">
            <button className="primary" disabled={reading||working}><Zap size={16}/>{session?.checkedAt?'Continue queue':'Start review queue'}</button>
            <button type="button" onClick={e=>{if(e.currentTarget.form?.reportValidity())saveSettings();}}>Save preferences</button>
            {session && <button type="button" onClick={()=>reset(true)}>Clear queue</button>}
          </div>
          {warning && <p role="status">{warning}</p>}
        </section>
      </fieldset>
    </form>}
    {working && <p role="status" className="notice">Checking listings and preparing documents on this device… {retry>1 && 'Attempt '+retry+' of 3.'} <button onClick={pause}>Cancel</button></p>}
    {checking && <p role="status" className="notice">Reading descriptions from Greenhouse… {checking.done} of {checking.total}. <button onClick={()=>request.current?.abort()}>Cancel check</button></p>}
    {problem && <p role="alert">{problem}</p>}
    {session && !setup && <div className="auto-results">
      <div className={'queue-layout'+(selected?'':' empty-queue')}>
        <section className="auto-banner" tabIndex={-1} aria-label="Review queue">
          <div className="queue-heading">
            <h2>{complete?'Queue complete':paused?'Queue paused':'Queue'} {!complete && <span>{ready.length}</span>}</h2>
            {!complete && <button disabled={working} onClick={()=>paused?void scan():pause()}>
              {paused?<><Play size={16}/> Continue queue</>:<><Pause size={16}/> Pause</>}
            </button>}
          </div>
          {!!ready.length && <ul className="queue-list">
            {ready.map(card=>{
              const isSelected=card===selected;
              const label=!previewOnly && formTarget(card.job,session) ? 'Apply' : 'Review';
              return <li key={card.job.id} className={isSelected?'selected':''}>
                <button className="queue-select" aria-controls="queue-detail" aria-pressed={isSelected}
                  onClick={()=>{
                    setSelectedId(card.job.id);
                    if (window.matchMedia('(max-width: 850px)').matches)
                      requestAnimationFrame(()=>document.getElementById('queue-job')?.focus());
                  }}>
                  <Brand company={card.job.company}/>
                  <span>
                    <strong>{card.job.title}</strong>
                    {card.job.company}
                    <small>{paused?'Paused':previewOnly?'Preview only':isSelected?'Ready for review':'Queued'}</small>
                  </span>
                </button>
                <button className="queue-open" disabled={paused||working} aria-label={label}
                  title={label+' · '+card.job.title+' · '+card.job.company}
                  onClick={()=>{setSelectedId(card.job.id);reviewCard(card);}}>
                  <ArrowRight size={19}/>
                </button>
              </li>;
            })}
          </ul>}
        </section>
        {selected && <QueueDetail key={selected.job.id} card={selected} paused={paused} working={working}
          previewOnly={previewOnly} oneTime={oneTime} changed={resume.text.trim()!==selected.draft.resumeText.trim()}
          review={()=>reviewCard(selected)} view={()=>setReview(selected)} finish={action=>setProblem(finish(selected,action))}/>}
        <div className="queue-controls">
          <button className="queue-edit" disabled={working} onClick={edit}>
            <SlidersHorizontal size={20}/>
            <span>{complete?'New queue':'Edit preferences'}
              <small aria-hidden>{batch?.minimum ?? filters.minMatch}% minimum match · {filters.dailyCap} per day</small>
            </span><ArrowRight size={17}/>
          </button>
          {oneTime && <p role="status">Preview only. Your next check uses {filters.minMatch}%. To apply at a different minimum, edit preferences and start a regular check.</p>}
          <div className="actions">
            {!complete && !paused && <button disabled={working} onClick={()=>void scan()}><RefreshCw size={14}/> Refresh queue</button>}
            {!complete && <button onClick={()=>reset(false)}>Stop</button>}
            <button onClick={()=>reset(true)}>Clear queue</button>
          </div>
        </div>
      </div>
      <div className="queue-summary">
        <strong>{countries.get(filters.country)} · {roleOptions.find(([key])=>key===filters.role)?.[1] || 'All roles'}</strong>
        <span>{ready.length} {oneTime?'to preview':'ready'} · {session.opened.length+session.manualOpened} saved for handoff · {session.skipped.length} skipped</span>
      </div>
      {!resume.id && <ResumeSave base={resume} versions={versions} disabled={working} onSaved={chooseDefault}/>}
      {complete && <div className="panel"><CheckCircle2 size={18}/> Review finished. Record employer confirmations or uncertain submissions in <a href="/application-tracker/">Tracker <ArrowRight size={14}/></a>.</div>}
      {batch && !complete && <>
        <p className="auto-count">
          {batch.candidates>batch.checked && <span>Each refresh checks another set of available pages, keeping waiting jobs first. </span>}
          <strong>Your filters</strong> · {batch.checked} of {batch.candidates} candidates checked in detail · {batch.total} eligible at last check · {batch.pending.length} awaiting descriptions
          <span className="muted"><strong>Whole feed</strong> · {batch.scanned} listings scanned · {batch.external} without a direct ATS link · {batch.needsText} need a description</span>
          {!!(batch.hidden||batch.capped) && <span className="muted">Excluded from ranking · {batch.hidden} duplicates or active applications · {batch.capped} over company limit</span>}
        </p>
        <p className="muted">Checked {new Date(batch.scannedAt).toLocaleTimeString()} · Feed updated {new Date(batch.refreshed).toLocaleString()}. {paused?'Checks paused.':filters.hourly?(filters.backgroundChecks?'Hourly checks while open, ':'Hourly checks while visible, ')+filters.from+' to '+filters.until+' '+zoneName(filters)+'.':'Hourly checks off.'} {batch.checked<batch.candidates && 'Each pass checks up to five pages of likely matches.'}</p>
        {batch.delayed && <p className="notice">Some sources may be delayed. Check availability before applying.</p>}
        {warning && <p role="status" className="panel">{warning}</p>}
        {bestBelow && <section className="panel auto-card close-match">
          <h3>No direct job reached {batch.minimum}%. Best match · {bestBelow.score}%</h3>
          <ol className="closest-list">
            {batch.closest.map((row,index)=><li key={index}>
              <strong>{row.score}%</strong> · {row.title} · {row.company}
              <p className="muted">{row.terms.length ? 'Unverified in your resume · '+row.terms.join(', ') : 'Review the experience and qualification requirements.'}</p>
            </li>)}
          </ol>
          {bestBelow.score>0 ? <>
            <p>Check again at {bestBelow.score}% to preview drafts only. Your saved minimum stays at {filters.minMatch}%. No applications will be sent.</p>
            <button className="primary" disabled={paused||working} onClick={()=>void scan(true)}>Preview from {bestBelow.score}% once <ArrowRight size={15}/></button>
          </> : <p>Try a different role or check that your resume includes relevant experience.</p>}
        </section>}
        <BoardMatches boards={batch.boards} minimum={batch.minimum} active={!paused&&!working&&!review&&!manual&&!checking&&!previewOnly} draft={draftBoard}/>
        {!!batch.pending.length && <PendingDescriptions key={batch.scannedAt} rows={batch.pending}
          active={!paused&&!working&&!review&&!manual&&!checking} checkable={checkable.length} check={()=>void checkDescriptions()} previewOnly={previewOnly} prepare={openPending} remove={hidePending}/>}
      </>}
    </div>}
    <SubmissionAccess/>
    {!!session?.history.length && <details className="panel pilot-log"><summary>Activity · {session.history.length} recent events</summary>
      <p className="muted">The last 40 events stay on this device until you stop or clear the queue. A handoff does not confirm submission.</p>
      <ol>{session.history.map((event,i)=><li key={i}>
        <div><strong>{activityLabels[event.action]}</strong>{event.subject && <small>{event.subject}</small>}</div>
        <time dateTime={new Date(event.at).toISOString()}>{new Date(event.at).toLocaleString()}</time>
      </li>)}</ol>
    </details>}
    <React.Suspense fallback={<p className="notice" role="status">Opening application…</p>}>
      {review && <Apply key={review.job.id} job={review.job} versions={versions} base={resume} setBase={setBase} close={closeReview}
        tracked={false} prepared={{paused:paused||previewOnly,dryRun:previewOnly,draft:review.draft,score:review.score,onOpen:(score,pack)=>finish(review,'opened',score,pack)}}/>}
      {boardJob && <Apply key={boardJob.id} job={boardJob} versions={versions} base={resume.text ? resume : null} setBase={setBase} close={closeBoard} tracked={false}/>}
      {manual && <Apply job={manual.job} versions={versions} base={manual.base} setBase={value=>setManual(current=>current&&{...current,base:value})} close={closeReview}
        tracked={false} prepared={{picked:true,
          onCapture:!previewOnly&&manual.job.metadataOnly ? (text,deadline)=>capture(manual.job,manual.country,text,deadline) : undefined,
          pickedDescription:manual.pickedDescription,pickedUntil:manual.pickedUntil,paused:previewOnly||picksPaused,dryRun:previewOnly,draft:null,score:null,onOpen:finishPick}}/>}
    </React.Suspense>
  </section>;
}
