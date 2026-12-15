import { resumeLabel, savedResumeLabel } from '../extension/resume-name.mjs';
import { locationSummary } from './lib/listing-display.mjs';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, FileText, LockKeyhole, Pause, Play, RefreshCw, SlidersHorizontal, Zap } from 'lucide-react';
import Apply, { type Version } from './apply';
import { countries, roleOptions, sponsorshipLabels, isExpired, safeHttps } from './lib/jobs.mjs';
import { localDateKey } from './lib/calendar.mjs';
import { readLocal, saveLocal } from './lib/local.mjs';
import { recordReview } from './lib/track-job.mjs';
import { isBlocked } from './lib/autopilot.mjs';
import { extractResume } from './lib/documents';
import { buildBatch, readSession, initial, incomingFilters, preferences, type Session, type Batch, type Card, type Filters } from './lib/auto-session';
import './apply-page.css';
import './auto-apply.css';

type Props = {startFilters?:Record<string,unknown>, base:Version|null, setBase:(value:Version|null)=>void, versions:Version[]};
import {guard, type validatePack} from './lib/records.mjs';
import {due, interval, refreshWithRetry} from './lib/watch.mjs';
import DiscoveryFields from './discovery-fields';
const options = (choices:string[]) => choices.map(value => <option value={value} key={value}>{value[0].toUpperCase()+value.slice(1)}</option>);
const resumeError = 'Choose or paste a resume to prepare your applications.';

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
      <h3>Review first · On</h3>
      <p>Prepare drafts only. You decide what to share and submit. The daily limit counts tracked openings and applications, including unverified ones.</p>
      <label>Daily limit<input type="number" min="1" max="50" required {...field('dailyCap')}/></label>
      <label className="check"><input type="checkbox" checked={f.pauseInterviews} onChange={e=>update({...f,pauseInterviews:e.target.checked})}/>Pause when an interview is scheduled</label>
      <label className="check"><input type="checkbox" checked={f.hourly} onChange={e=>update({...f,hourly:e.target.checked})}/>Check hourly while this tab is visible</label>
      {f.hourly && <>
        <div className="columns">
          <label>Check from<input type="time" required {...field('from')}/></label>
          <label>Until<input type="time" required {...field('until')}/></label>
        </div>
        <p>Device time. Equal times allow all day. Start runs one check now. Automatic checks stop at the queue limit or when you leave.</p>
        <label className="check"><input type="checkbox" checked={f.notifications} onChange={e=>void notify(e.target.checked)}/>Show a local count notification after each check</label>
        {permission && <p role="status">{permission}</p>}
      </>}
    </div>
    <details open={!!(f.included||f.mustInclude||f.mustExclude||f.sponsorship||f.excluded||f.type||f.level||f.workplace||f.industry||f.minSalary||f.location||f.since||f.relocation)}>
      <summary>More filters</summary>
      <div className="columns">
        <label>Employment type<select {...field('type')}><option value="">Any type</option>{options(['full-time','part-time','contract','freelance','permanent','internship'])}</select></label>
        <label>Seniority<select {...field('level')}><option value="">Any level</option>{options(['entry','experienced','senior','leadership'])}</select></label>
        <label>Visa sponsorship<select {...field('sponsorship')}><option value="">Any status</option>
          {Object.entries(sponsorshipLabels).map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label>
        <label>Workplace<select {...field('workplace')}><option value="">Anywhere</option>{options(['remote','hybrid','onsite'])}</select></label>
        <label>Industry<input maxLength={100} {...field('industry')}/></label>
        <label>City or region<input maxLength={100} {...field('location')}/></label>
        <DiscoveryFields value={f} set={(key,value)=>update({...f,[key]:value,...(key==='currency'?{minSalary:'',maxSalary:''}:{})})}/>
        <label>Posted since<input ref={sinceInput} type="date" {...field('since')}/></label>
        <label className="check"><input type="checkbox" checked={f.relocation} onChange={e=>update({...f,relocation:e.target.checked})}/>Relocation assistance</label>
      </div>
      <p className="muted">Separate items with commas. Use exact company names. The queue skips listings without a description. Open those in Jobs to add the employer’s text.</p>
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
    versions.find(v => v.id === filters.resumeId) ?? (session && base?.id ? null : base) ?? {id:'',name:'',text:''});
  const [batch,setBatch] = useState<Batch|null>(null);
  const [review,setReview] = useState<Card|null>(null);
  const [paused,setPaused] = useState(!!session);
  const [reading,setReading] = useState(false);
  const [working,setWorking] = useState(false);
  const [warning,setWarning] = useState('');
  const [problem,setProblem] = useState('');
  const [retry,setRetry] = useState(1);
  const [fileError,setFileError]=useState('');
  const request = useRef<AbortController|null>(null);
  const quota=()=>guard(readLocal('tracker',[]),filters);
  const complete = !!session && session.opened.length + session.skipped.length >= Number(session.filters.limit);
  const setup = !batch && !complete;
  const ready = batch?.cards ?? [];
  const conflict = () => readSession()?.revision !== session?.revision;
  const otherTab = 'Your queue changed in another tab. Reload before continuing.';

  function persist(next:Session) {
    if (conflict()) { setProblem(otherTab); setPaused(true); return false; }
    const changed = {...next,revision:crypto.randomUUID()};
    if (!saveLocal('autopilot',changed)) {
      setProblem('Local storage is unavailable or full. Use One job to prepare a single application.'); return false;
    }
    setSession(changed);
    return true;
  }
  async function scan() {
    if (working || reading || complete || review || request.current) return;
    if (!resume.text.trim()) return setProblem(resumeError);
    if (resume.text.length>100000 || resume.text.split(/\r\n?|\n/).length>2000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069\ufffe\uffff\p{Cs}]/u.test(resume.text))
      return setProblem('Use plain text with at most 100,000 characters and 2,000 lines. Remove unsupported control characters.');
    if (conflict()) return setProblem(otherTab);
    const {reason}=quota();
    if(reason){pause();return setProblem(reason);}
    if(filters.minSalary && filters.maxSalary && Number(filters.minSalary)>Number(filters.maxSalary))
      return setProblem('Maximum pay must be at least the minimum.');
    setRetry(1);
    const settings = {...filters,currency:filters.currency.toUpperCase(),resumeId:resume.id};
    const next = session ?? {filters:settings,opened:[],skipped:[],waiting:[],revision:''};
    const current = new AbortController();
    request.current = current;
    const timer = window.setTimeout(()=>current.abort(),60_000);
    setWorking(true); setProblem(''); setWarning('');
    try {
      const result:Batch = await refreshWithRetry(()=>buildBatch(settings,resume.text,next,current.signal),current.signal,setRetry);
      if (quota().reason) {pause();setProblem(quota().reason);return;}
      if (current !== request.current) return;
      current.signal.throwIfAborted();
      if (!persist({...next,filters:settings,waiting:result.cards.map(card=>card.job.id)})) return;
      setFilters(settings); setBatch(result); setPaused(false);
      setBase(resume);
      if(settings.hourly && settings.notifications && 'Notification' in window && Notification.permission==='granted') {
        try {new Notification('CareerKit review queue',{body:result.cards.length+' ready for review · '+result.checked+' listings checked in detail',tag:'careerkit-summary'});}
        catch {setWarning('This device could not show a notification. Check the queue here.');}
      }
      if (!batch) requestAnimationFrame(()=>document.querySelector<HTMLElement>('.auto-banner')?.focus());
      if (!result.cards.length) setWarning(result.below > 0
        ? 'No checked job reached your minimum score. Lower the threshold or use a resume with more relevant evidence.'
        : 'No eligible matches in the checked listings. Adjust your filters or refresh later.');
    } catch {
      if (request.current === current) {
        setPaused(true);
        setProblem('Could not refresh the review queue. Check your connection and try again. No applications were sent.');
      }
    } finally {
      window.clearTimeout(timer);
      if (request.current === current) { request.current = null; setWorking(false); }
    }
  }
  function pause() {
    request.current?.abort(); request.current=null;
    setWorking(false); setPaused(true);
  }
  useEffect(() => {
    function sync(e:StorageEvent) {
      if(e.key==='careerkit:tracker') {
        const reason=guard(readLocal('tracker',[]),readSession()?.filters).reason;
        if(reason){pause(); setProblem(reason);}
      }
      if (!e.key || e.key === 'careerkit:autopilot' || e.key === 'careerkit:resumes') {
        pause(); setReview(null); setBatch(null); setProblem(otherTab);
      }
    }
    window.addEventListener('storage',sync);
    return () => { request.current?.abort(); request.current=null; window.removeEventListener('storage',sync); };
  },[]);
  useEffect(() => {
    if (!batch || !filters.hourly || paused || working || complete || review) return;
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
  },[batch,paused,working,complete,review,filters]);
  async function importFile(file?:File) {
    if (!file) return;
    setReading(true); setFileError(''); setProblem('');
    try { setResume({id:'',name:resumeLabel(file.name).slice(0,240),text:await extractResume(file)}); }
    catch (error) { setResume({id:'',name:'',text:''});setFileError((error instanceof Error ? error.message : 'Unable to read this resume.')+' Paste the text below or choose another file.'); }
    finally { setReading(false); }
  }
  function reset(clear:boolean) {
    if (conflict()) { setProblem(otherTab); return; }
    if (clear && !confirm('Clear this queue and its filters? Applications in Tracker and saved resumes stay here.')) return;
    pause();
    try { localStorage.removeItem('careerkit:autopilot'); }
    catch { setProblem('This browser blocked clearing the queue.'); return; }
    setSession(null); setBatch(null); setReview(null); setProblem(''); setWarning(''); setPaused(false);
    if (clear) setFilters(incoming ?? initial);
    setIncoming(null);
    window.scrollTo(0,0);
  }
  function finish(card:Card,action:'opened'|'skipped',score:number|null=null,pack?:ReturnType<typeof validatePack>) {
    if (!session || !batch || complete || paused || working || conflict() || !session.waiting.includes(card.job.id)) return otherTab;
    if (action === 'opened') {
      if (isExpired(card.job) || Date.now()-batch.scannedAt>=interval) return 'Close this draft and refresh the queue to recheck the listing.';
      if (isBlocked(card.job,readLocal('tracker',[]))) return 'This job is already in Tracker. Check its status before continuing.';
      const {reason}=quota();
      if(reason || !pack) return reason || 'Review this pack before continuing.';
      const outcome = recordReview(card.job,resume.name,score,pack);
      if (outcome !== 'added') return 'Could not add this job. Check Tracker for an existing record and verify browser storage.';
    }
    const remaining = ready.filter(item=>item.job.id!==card.job.id);
    if (!persist({...session,waiting:remaining.map(item=>item.job.id),[action]:[...session[action],card.job.id]})) return 'Could not update the queue. Check Tracker before continuing.';
    setBatch({...batch,cards:remaining}); setWarning('');
    return '';
  }
  return <section className="autopilot">
    <p className="intro">CareerKit finds matches and prepares a resume and cover letter for each. You review every draft and submit on the employer’s site.</p>
    {incoming && session && <p className="notice">You already have a queue. Clear it to use your new Jobs filters.</p>}
    {setup && <form onSubmit={e=>{e.preventDefault(); void scan();}} autoComplete="off">
      {session && <p className="notice">Queue paused · {session.waiting.length} waiting at last check. Continue to recheck availability and rebuild drafts. Unsaved resumes must be added again.</p>}
      <fieldset disabled={working||reading} className="auto-grid">
        <Targets filters={filters} update={setFilters}/>
        <section className="panel auto-resume">
          <h2><FileText size={19}/> Your resume</h2>
          {!!versions.length && <label>Saved resume<select value={resume.id} onChange={e => setResume(versions.find(v=>v.id===e.target.value)??{id:'',name:'',text:''})}>
            <option value="">Use another resume</option>{versions.map(v=><option value={v.id} key={v.id}>{savedResumeLabel(v,versions)}</option>)}</select></label>}
          <label>Import PDF, DOCX or TXT · up to 5 MB<input type="file" accept=".pdf,.docx,.txt" disabled={reading||working} onChange={e=>{ void importFile(e.target.files?.[0]); e.target.value=''; }}/></label>
          {fileError && <p role="alert">{fileError}</p>}
          <label>Resume for review queue<textarea rows={6} maxLength={100000} value={resume.text} disabled={reading||working}
            onChange={e=>{setFileError('');setResume({id:'',name:'',text:e.target.value});}} placeholder="Paste your standard resume here"/></label>
          <p className="muted"><LockKeyhole size={14}/> Filters and queue IDs stay in this browser. Drafts stay in memory until you choose to save a reviewed pack in Tracker. Checks run while this tab is open and visible.</p>
          <button className="primary" disabled={reading||working}><Zap size={16}/>{session?'Continue queue':'Start review queue'}</button>
          {session && <button type="button" onClick={()=>reset(true)}>Clear queue</button>}
        </section>
      </fieldset>
    </form>}
    {working && <p role="status" className="notice">Checking listings and preparing documents on this device… {retry>1 && 'Attempt '+retry+' of 3.'} <button onClick={pause}>Cancel</button></p>}
    {problem && <p role="alert">{problem}</p>}
    {session && !setup && <div className="auto-results">
      <div className="auto-banner panel" tabIndex={-1}>
        <div><h2>{complete?'Queue complete':paused?'Queue paused':'Review queue'}</h2>
          <p>{ready.length} ready · {session.opened.length} opened · {session.skipped.length} skipped</p>
          <p>Today · {quota().used} of {quota().cap} tracked openings or applications</p>
          <p className="muted">{countries.get(filters.country)} · {roleOptions.find(([key])=>key===filters.role)?.[1] || 'All roles'} · Minimum match {filters.minMatch}%</p>
        </div>
        <div className="actions">
          {!complete && <button disabled={working} onClick={()=>paused?void scan():pause()}>{paused?<><Play size={14}/> Continue queue</>:<><Pause size={14}/> Pause</>}</button>}
          {!complete && !paused && <button disabled={working} onClick={()=>void scan()}><RefreshCw size={14}/> Refresh queue</button>}
          <button disabled={working} onClick={()=>reset(false)}>{complete?'New queue':'Edit preferences'}</button>
          {!complete && <button onClick={()=>reset(false)}>Stop</button>}
          <button onClick={()=>reset(true)}>Clear queue</button>
        </div>
      </div>
      {complete && <div className="panel"><CheckCircle2 size={18}/> Review finished. Record employer confirmations or uncertain submissions in <a href="/application-tracker/">Tracker <ArrowRight size={14}/></a>.</div>}
      {batch && !complete && <>
        <p className="muted auto-count">{batch.scanned} listings scanned · {batch.checked} of {batch.candidates} candidates checked in detail · {batch.total} eligible at last check · {batch.hidden} duplicates or active applications excluded</p>
        <p className="muted">Checked {new Date(batch.scannedAt).toLocaleTimeString()} · Feed updated {new Date(batch.refreshed).toLocaleString()}. {paused?'Checks paused.':filters.hourly?'Hourly checks while visible, '+filters.from+' to '+filters.until+' local time.':'Hourly checks off.'} {batch.checked<batch.candidates && 'Each pass checks up to five pages of likely matches.'}</p>
        {batch.delayed && <p className="notice">Some sources may be delayed. Check availability before applying.</p>}
        {warning && <p role="status" className="panel">{warning}</p>}
        {ready.map(card=><article key={card.job.id} className="panel auto-card">
          <div className="auto-line"><div><h3>{card.job.title}</h3><p>{card.job.company} · {locationSummary(card.job) || 'Check location'} · <a href={safeHttps(card.job.applyUrl)} rel="noopener noreferrer" target="_blank">{card.job.source}</a></p></div>
            <strong className="auto-score">{card.score===null?'Unscored':card.score+'% match'}</strong></div>
          <p className="auto-skills">{card.matched.length ? 'In your resume · '+card.matched.slice(0,6).join(', ') : 'Check the role requirements manually.'}</p>
          {!!card.gaps.length && <p className="muted">Check before applying · {card.gaps.slice(0,5).join(', ')}</p>}
          <Evidence card={card}/>
          <div className="actions"><button className="primary" disabled={paused||working} onClick={()=>{
            if (isExpired(card.job) || isBlocked(card.job,readLocal('tracker',[]))) {setProblem('This listing has expired or is already in Tracker. Refresh the queue.');return;}
            setReview(card);
          }}>Review <ArrowRight size={15}/></button>
          {paused && !working && <button onClick={()=>setReview(card)}>View prepared documents</button>}
          <button disabled={paused||working} onClick={()=>setProblem(finish(card,'skipped'))}>Skip</button></div>
        </article>)}
      </>}
    </div>}
    {review && <Apply job={review.job} versions={versions} base={resume} setBase={setBase} close={()=>{setReview(null); const {reason}=quota();if(reason){pause();setProblem(reason);}}}
      tracked={false} prepared={{paused,draft:review.draft,score:review.score,onOpen:(score,pack)=>finish(review,'opened',score,pack)}}/>}
  </section>;
}
