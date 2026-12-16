import SubmissionAccess from './submission-access';
import { resumeLabel, savedResumeLabel } from '../extension/resume-name.mjs';
import { locationSummary, portalName } from './lib/listing-display.mjs';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, FileText, LockKeyhole, Pause, Play, RefreshCw, SlidersHorizontal, Zap } from 'lucide-react';
import type { Version } from './apply';
import { countries, roleOptions, sponsorshipLabels } from './lib/jobs.mjs';
import { localDateKey } from './lib/calendar.mjs';
import { readLocal, saveLocal } from './lib/local.mjs';
import { employmentOptions } from './lib/employment.mjs';
import { recordReview } from './lib/track-job.mjs';
import { isBlocked } from './lib/autopilot.mjs';
import { resumeWarning } from './lib/resume-warning.mjs';
import { activityLabels, buildBatch, currentAts, removeCaptured, completeSession, emptySession, readSession, resolvePick, storeSession,
  initial, incomingFilters, preferences, type Session, type Batch, type Card, type Filters, type PickedJob } from './lib/auto-session';
import './apply-page.css';
import './auto-apply.css';

type Props = {startFilters?:Record<string,unknown>, base:Version|null, setBase:(value:Version|null)=>void, versions:Version[]};
import {guard, type validatePack} from './lib/records.mjs';
import {due, interval, refreshWithRetry} from './lib/watch.mjs';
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
        <option value="1">Last 24 hours</option><option value="3">Last 3 days</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option>
        <option value="custom">Custom date</option>
      </select></label>
      <label>Minimum match (%)<input type="number" min="0" max="100" required {...field('minMatch')}/></label>
      <label>Queue size<input type="number" min="1" max="10" required {...field('limit')}/></label>
    </div>
    <p className="muted">Up to 10 jobs. Choose 0% to include jobs with no scorable skills.</p>
    <div className="guardrails">
      <h3>Application limits</h3>
      <p>Counts tracked openings and applications, including unverified ones. Both limits reset at midnight on this device.</p>
      <div className="columns">
        <label>Daily limit<input type="number" min="1" max="50" required {...field('dailyCap')}/></label>
        <label>Per company per day<input type="number" min="1" max="10" required {...field('companyCap')}/></label>
      </div>
      <label className="check"><input type="checkbox" checked={f.pauseInterviews} onChange={e=>update({...f,pauseInterviews:e.target.checked})}/>Pause when an interview is scheduled</label>
      <label className="check"><input type="checkbox" checked={f.hourly} onChange={e=>update({...f,hourly:e.target.checked})}/>Check hourly while this tab is visible</label>
      {f.hourly && <>
        <div className="columns">
          <label>Check from<input type="time" required {...field('from')}/></label>
          <label>Until<input type="time" required {...field('until')}/></label>
        </div>
        <label>Schedule time zone<select {...field('timeZone')}>
          <option value="local">Device · {zoneName({...f,timeZone:'local'})}</option>
          {options(zones)}
        </select></label>
        <p>Equal times allow all day. Start checks now. Hourly checks run within this window while this tab is open and visible.</p>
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
        <label>Workplace<select {...field('workplace')}><option value="">Anywhere</option>{options(['remote','hybrid','onsite'])}</select></label>
        <label>Industry<input maxLength={100} {...field('industry')}/></label>
        <label>City or region<input maxLength={100} {...field('location')}/></label>
        <label>Company contains<input maxLength={100} {...field('company')}/></label>
        <label>All skills<input maxLength={500} placeholder="SQL, Python" {...field('skills')}/></label>
        <DiscoveryFields value={f} set={(key,value)=>update({...f,[key]:value,...(key==='currency'?{minSalary:'',maxSalary:''}:{})})}/>
        <label>Posted since<input ref={sinceInput} type="date" {...field('since')}/></label>
        <label className="check"><input type="checkbox" checked={f.relocation} onChange={e=>update({...f,relocation:e.target.checked})}/>Relocation assistance</label>
      </div>
      <p className="muted">Separate items with commas. Use exact company names below. Add jobs without descriptions manually from Jobs.</p>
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

export default function AutoApply({base,setBase,versions,startFilters}:Props) {
  const [incoming,setIncoming] = useState(()=>startFilters?preferences(startFilters):incomingFilters());
  const [session,setSession] = useState<Session|null>(readSession);
  const [filters,setFilters] = useState(session?.filters ?? incoming ?? initial);
  const [resume,setResume] = useState<Version>(() =>
    versions.find(v => v.id === filters.resumeId) ?? (session?.checkedAt && base?.id ? null : base) ?? {id:'',name:'',text:''});
  const documentWarning = React.useMemo(()=>resumeWarning(resume.text),[resume.text]);
  const [batch,setBatch] = useState<Batch|null>(null);
  const [review,setReview] = useState<Card|null>(null);
  const [manual,setManual]=useState<{job:any,at:number,base:Version|null,pickedDescription?:string,pickedUntil?:number}|null>(null);
  const [paused,setPaused] = useState(!!session?.checkedAt);
  const [reading,setReading] = useState(false);
  const [working,setWorking] = useState(false);
  const [warning,setWarning] = useState('');
  const [problem,setProblem] = useState('');
  const [retry,setRetry] = useState(1);
  const [fileError,setFileError]=useState('');
  const request = useRef<AbortController|null>(null);
  const quota=(company='')=>guard(readLocal('tracker',[]),filters,new Date(),company);
  const complete = !!session && completeSession(session);
  const setup = !batch && !complete;
  const ready = batch?.cards ?? [];
  const bestBelow = batch?.bestBelow;
  const oneTime = !!batch && batch.minimum < Number(filters.minMatch);
  const previewOnly = filters.dryRun || oneTime;
  const revision=useRef(session?.revision);
  const ownsQueue=useRef(false);
  const conflict = () => readSession()?.revision !== revision.current;
  const otherTab = 'Your queue changed in another tab. Reload before continuing.';
  const picks=session?.picks??[];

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
    return preferences({...filters,currency:filters.currency.toUpperCase(),resumeId:resume.id});
  }
  function saveSettings() {
    const next=settings();
    if (!next) return;
    const changed={...(session??emptySession()),filters:next,activeUntil:0};
    if (persist(changed,'saved')) {setFilters(next);setWarning('Preferences saved in this browser.');setProblem('');}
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
      setFilters(config); setBatch(result); setPaused(false);
      setBase(resume);
      if(!previewClosest && config.hourly && config.notifications && 'Notification' in window && Notification.permission==='granted') {
        try {new Notification('CareerKit review queue',{body:result.cards.length+' ready for review · '+result.checked+' listings checked in detail',tag:'careerkit-summary'});}
        catch {setWarning('This device could not show a notification. Check the queue here.');}
      }
      if (!batch || previewClosest) requestAnimationFrame(()=>document.querySelector<HTMLElement>('.auto-banner')?.focus());
      if (!result.cards.length && !result.bestBelow) setWarning(result.below > 0
        ? 'The checked descriptions had no scorable requirements. Open a listing in Jobs to review it manually.'
        : !result.checked && result.needsText
          ? 'Direct jobs without descriptions need your review. In Jobs, prepare the role and add the reviewed description to this queue.'
          : !result.checked && result.external
            ? 'No matching direct employer listings with descriptions. External listings can still be used for local document preparation in Jobs.'
            : 'No eligible matches in the checked listings. Adjust your filters or refresh later.');
    } catch {
      if (request.current === current) {
        setPaused(true);
        persist({...next,filters:config,activeUntil:0},'failed');
        setProblem('Could not refresh the review queue. Check your connection and try again. No applications were sent.');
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
      if (!e.key || e.key === 'careerkit:autopilot' || e.key === 'careerkit:resumes') {
        const current=readSession();
        if (e.key==='careerkit:autopilot' && current && current.revision===revision.current) return;
        cancelCheck(); setReview(null);setManual(null);setBatch(null);
        revision.current=current?.revision;
        setSession(current);
        setFilters(current?.filters??initial);
        if (e.key==='careerkit:resumes' || !e.key) {
          setResume({id:'',name:'',text:''});setProblem(otherTab);
        } else setWarning(current?'Queue updated in another tab. Recheck before reviewing.':'Queue stopped in another tab.');
      }
    }
    function release() {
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
  useEffect(() => {
    if (!batch || !filters.hourly || paused || working || complete || review || manual) return;
    const check = () => {
      if (!document.hidden && navigator.onLine && due(filters,batch.scannedAt)) void scan();
    };
    const timer = window.setInterval(check,60_000);
    document.addEventListener('visibilitychange',check);
    window.addEventListener('online',check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange',check);
      window.removeEventListener('online',check);
    };
  },[batch,paused,working,complete,review,manual,filters]);
  async function importFile(file?:File) {
    if (!file) return;
    setReading(true); setFileError(''); setProblem('');
    try {
      const {extractResume}=await import('./lib/documents').catch(()=>{
        throw new Error('The local resume reader could not load. Refresh to try again.');
      });
      setResume({id:'',name:resumeLabel(file.name).slice(0,240),text:await extractResume(file)});
    }
    catch (error) { setResume({id:'',name:'',text:''});setFileError((error instanceof Error ? error.message : 'Unable to read this resume.')+' Paste the text below or choose another file.'); }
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
    setSession(null); setBatch(null); setReview(null);setManual(null); setProblem(''); setWarning(''); setPaused(false);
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
  async function preparePick(pick:PickedJob) {
    if (!session || request.current || working || reading || manual || review) return;
    const reason=quota(pick.company).reason;
    if (reason) return setProblem(reason);
    const current=new AbortController();
    const timer=window.setTimeout(()=>current.abort(),60000);
    request.current=current;
    setWorking(true);setRetry(1);setProblem('');setWarning('');
    try {
      const selected=await refreshWithRetry(()=>resolvePick(pick,current.signal),current.signal,setRetry);
      current.signal.throwIfAborted();
      if (current!==request.current) return;
      if (conflict()) return setProblem(otherTab);
      if (!selected) {
        removeCaptured(pick);
        persist(session,'expired',pick.title+' · '+pick.company);
        return setProblem('This posting or its saved description changed, expired or is missing from this tab. Remove it and check Jobs for an updated listing.');
      }
      if (isBlocked(selected.job,readLocal('tracker',[]))) return setProblem('This job is already in Tracker.');
      setManual({...selected,at:Date.now(),base:resume.text ? resume : null});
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
    if (previewOnly || !pack || !currentAts(job) || pack.sourceUrl!==job.applyUrl || (manual.pickedUntil??Infinity)<=Date.now() || Date.now()-at>=interval) return 'Close this draft and recheck the listing before continuing.';
    const reason=quota(job.company).reason;
    if (reason) return reason;
    if (isBlocked(job,readLocal('tracker',[]))) return 'This job is already in Tracker.';
    if (recordReview(job,manual.base?.name??'',score,pack)!=='added') return 'Could not save this review. Check Tracker and browser storage.';
    if (!persist({...session,manualOpened:session.manualOpened+1,picks:picks.filter(item=>item.id!==job.id)},'opened',job.title+' · '+job.company))
      return 'Saved in Tracker. Check that record before continuing.';
    const removed=picks.find(item=>item.id===job.id);
    if (removed) removeCaptured(removed);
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
  const state=working?'Checking':complete?'Complete':!session?.checkedAt?'Off':paused?'Paused':'Active';
  function closeReview() {
    setReview(null);setManual(null);
    const {reason}=quota();
    if(reason){pause();setProblem(reason);}
  }
  return <section className="autopilot">
    <div className="pilot-summary">
      <div><strong className={'pilot-state'+(state==='Active'?' running':'')}><Zap size={15}/> {state}</strong>
        <span>{oneTime?'One-time preview':filters.dryRun?'Dry run':'Review first · On'}</span></div>
      <span>{limits.used} of {limits.cap} today · {picks.length+(session?.waiting.length??0)} queued</span>
    </div>
    <p className="intro">CareerKit ranks direct employer postings with descriptions and prepares drafts on this device. Review each draft before sharing. Checks stop when you leave.</p>
    <SubmissionAccess/>
    {!!picks.length && <section className="panel picked-jobs">
      <h2>Added from Jobs</h2>
      <p className="muted">Recheck individual jobs separately from automatic matching. Your daily limits still apply.</p>
      {picks.map(pick=><article key={pick.id}>
        <div><h3>{pick.title}</h3><small>{pick.company} · {countries.get(pick.country)}{pick.capture?' · Requires the original tab':''}</small></div>
        <div className="actions">
          <button type="button" disabled={working||reading} onClick={()=>void preparePick(pick)}>Prepare <ArrowRight size={15}/></button>
          <button type="button" disabled={working} onClick={()=>{if(session && persist({...session,picks:picks.filter(item=>item.id!==pick.id)},
            'removed',pick.title+' · '+pick.company)) removeCaptured(pick);}}>Remove</button>
        </div>
      </article>)}
    </section>}
    {incoming && session && <p className="notice">You already have a queue. Clear it to use your new Jobs filters.</p>}
    {setup && <form onSubmit={e=>{e.preventDefault(); void scan();}} autoComplete="off">
      {!!session?.checkedAt && <p className="notice">Queue paused · {session.waiting.length} waiting at last check. Continue to recheck availability and rebuild drafts. Unsaved resumes must be added again.</p>}
      <fieldset disabled={working||reading} className="auto-grid">
        <Targets filters={filters} update={setFilters}/>
        <section className="panel auto-resume">
          <h2><FileText size={19}/> Your resume</h2>
          {!!versions.length && <label>Saved resume<select value={resume.id} onChange={e => setResume(versions.find(v=>v.id===e.target.value)??{id:'',name:'',text:''})}>
            <option value="">Use another resume</option>{versions.map(v=><option value={v.id} key={v.id}>{savedResumeLabel(v,versions)}</option>)}</select></label>}
          <label>Import PDF, DOCX or TXT · up to 5 MB<input type="file" accept=".pdf,.docx,.txt" disabled={reading||working} onChange={e=>{ void importFile(e.target.files?.[0]); e.target.value=''; }}/></label>
          {fileError && <p role="alert">{fileError}</p>}
          {documentWarning && <p role="status" className="notice">{documentWarning}</p>}
          <label>Resume for review queue<textarea rows={6} maxLength={100000} value={resume.text} disabled={reading||working}
            onChange={e=>{setFileError('');setResume({id:'',name:'',text:e.target.value});}} placeholder="Paste your standard resume here"/></label>
          <label>Run mode<select value={filters.dryRun?'dry':'review'} onChange={e=>setFilters({...filters,dryRun:e.target.value==='dry'})}>
            <option value="review">Review first</option><option value="dry">Dry run · Preview only</option>
          </select></label>
          <p className="muted">{filters.dryRun?'Try matching and drafting without opening a form, sharing or updating Tracker.':'You approve the documents before handoff. Starting this queue never sends an application.'}</p>
          <p className="muted"><LockKeyhole size={14}/> Preferences, queue and activity stay in this browser. Drafts stay in memory until you save a reviewed pack in Tracker.</p>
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
    {problem && <p role="alert">{problem}</p>}
    {session && !setup && <div className="auto-results">
      <div className="auto-banner panel" tabIndex={-1}>
        <div><h2>{complete?'Queue complete':paused?'Queue paused':'Review queue'}</h2>
          <p>{ready.length} {oneTime?'to preview':'ready'} · {session.opened.length+session.manualOpened} saved for handoff · {session.skipped.length} skipped</p>
          <p>Today · {quota().used} of {quota().cap} tracked openings or applications</p>
          <p className="muted">{countries.get(filters.country)} · {roleOptions.find(([key])=>key===filters.role)?.[1] || 'All roles'} · Minimum match {batch?.minimum ?? filters.minMatch}%</p>
          {oneTime && <p role="status">Preview only. Your next check uses {filters.minMatch}%. To apply at a different minimum, edit preferences and start a regular check.</p>}
        </div>
        <div className="actions">
          {!complete && <button disabled={working} onClick={()=>paused?void scan():pause()}>{paused?<><Play size={14}/> Continue queue</>:<><Pause size={14}/> Pause</>}</button>}
          {!complete && !paused && <button disabled={working} onClick={()=>void scan()}><RefreshCw size={14}/> Refresh queue</button>}
          <button disabled={working} onClick={edit}>{complete?'New queue':'Edit preferences'}</button>
          {!complete && <button onClick={()=>reset(false)}>Stop</button>}
          <button onClick={()=>reset(true)}>Clear queue</button>
        </div>
      </div>
      {complete && <div className="panel"><CheckCircle2 size={18}/> Review finished. Record employer confirmations or uncertain submissions in <a href="/application-tracker/">Tracker <ArrowRight size={14}/></a>.</div>}
      {batch && !complete && <>
        <p className="muted auto-count">{batch.scanned} listings scanned · {batch.checked} of {batch.candidates} candidates checked in detail · {batch.total} eligible at last check · {batch.external} without a direct ATS link · {batch.needsText} need a description · {batch.hidden} duplicates or active applications excluded · {batch.capped} over company limit</p>
        <p className="muted">Checked {new Date(batch.scannedAt).toLocaleTimeString()} · Feed updated {new Date(batch.refreshed).toLocaleString()}. {paused?'Checks paused.':filters.hourly?'Hourly checks while visible, '+filters.from+' to '+filters.until+' '+zoneName(filters)+'.':'Hourly checks off.'} {batch.checked<batch.candidates && 'Each pass checks up to five pages of likely matches.'}</p>
        {batch.delayed && <p className="notice">Some sources may be delayed. Check availability before applying.</p>}
        {warning && <p role="status" className="panel">{warning}</p>}
        {bestBelow && <section className="panel auto-card close-match">
          <h3>No checked job reached {batch.minimum}%. Best match · {bestBelow.score}%</h3>
          <p>{bestBelow.title} · {bestBelow.company}</p>
          {!!bestBelow.gaps.length && <p>Unverified in your resume · {bestBelow.gaps.join(', ')}</p>}
          {bestBelow.score>0 ? <>
            <p>Check again at {bestBelow.score}% to preview drafts only. Your saved minimum stays at {filters.minMatch}%. No applications will be sent.</p>
            <button className="primary" disabled={paused||working} onClick={()=>void scan(true)}>Preview from {bestBelow.score}% once <ArrowRight size={15}/></button>
          </> : <p>Try a different role or check that your resume includes relevant experience.</p>}
        </section>}
        {ready.map(card=><article key={card.job.id} className="panel auto-card">
          <div className="auto-line"><div><h3>{card.job.title}</h3><p>{card.job.company} · {locationSummary(card.job) || 'Check location'} · {card.job.source} · {portalName(card.job.applyUrl)} · Prepare only</p></div>
            <strong className="auto-score">{card.score===null?'Unscored':card.score+'% match'}</strong></div>
          <p className="auto-skills">{card.matched.length ? 'In your resume · '+card.matched.slice(0,6).join(', ') : 'Check the role requirements manually.'}</p>
          {!!card.gaps.length && <p className="muted">Check before applying · {card.gaps.slice(0,5).join(', ')}</p>}
          <Evidence card={card}/>
          <div className="actions"><button className="primary" disabled={paused||working} onClick={()=>{
            if (conflict()) {setProblem(otherTab);return;}
            if (!currentAts(card.job) || Date.now()-batch.scannedAt>=interval || isBlocked(card.job,readLocal('tracker',[]))) {
              setProblem('This listing needs rechecking or is already in Tracker. Refresh the queue.');return;
            }
            const reason=quota(card.job.company).reason;
            if (reason) {setProblem(reason);return;}
            setReview(card);
          }}>Review <ArrowRight size={15}/></button>
          {paused && !working && <button onClick={()=>setReview(card)}>View prepared documents</button>}
          {!oneTime && <>
            <button disabled={paused||working} onClick={()=>setProblem(finish(card,'skipped'))}>Skip</button>
            <button disabled={paused||working} onClick={()=>setProblem(finish(card,'removed'))}>Remove</button>
          </>}</div>
        </article>)}
      </>}
    </div>}
    {!!session?.history.length && <details className="panel pilot-log"><summary>Activity · {session.history.length} recent events</summary>
      <p className="muted">The last 40 events stay on this device until you stop or clear the queue. A handoff does not confirm submission.</p>
      <ol>{session.history.map((event,i)=><li key={i}>
        <div><strong>{activityLabels[event.action]}</strong>{event.subject && <small>{event.subject}</small>}</div>
        <time dateTime={new Date(event.at).toISOString()}>{new Date(event.at).toLocaleString()}</time>
      </li>)}</ol>
    </details>}
    <React.Suspense fallback={<p className="notice" role="status">Opening application…</p>}>
      {review && <Apply job={review.job} versions={versions} base={resume} setBase={setBase} close={closeReview}
        tracked={false} prepared={{paused:paused||previewOnly,dryRun:previewOnly,draft:review.draft,score:review.score,onOpen:(score,pack)=>finish(review,'opened',score,pack)}}/>}
      {manual && <Apply job={manual.job} versions={versions} base={manual.base} setBase={value=>setManual(current=>current&&{...current,base:value})} close={closeReview}
        tracked={false} prepared={{picked:true,pickedDescription:manual.pickedDescription,pickedUntil:manual.pickedUntil,paused:previewOnly,dryRun:previewOnly,draft:null,score:null,onOpen:finishPick}}/>}
    </React.Suspense>
  </section>;
}
