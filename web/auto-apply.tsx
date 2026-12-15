import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, FileText, LockKeyhole, Pause, Play, RefreshCw, SlidersHorizontal, Zap } from 'lucide-react';
import Apply, { type Version } from './apply';
import { countries, roleOptions, sponsorshipLabels, isExpired, safeHttps } from './lib/jobs.mjs';
import { localDateKey } from './lib/calendar.mjs';
import { readLocal, saveLocal } from './lib/local.mjs';
import { recordReview } from './lib/track-job.mjs';
import { isBlocked } from './lib/autopilot.mjs';
import { extractResume } from './lib/documents';
import { buildBatch, readSession, initial, incomingFilters, type Session, type Batch, type Card, type Filters } from './lib/auto-session';
import './auto-apply.css';

type Props = {base:Version|null, setBase:(value:Version|null)=>void, versions:Version[]};
const interval = 15 * 60_000;
const options = (choices:string[]) => choices.map(value => <option value={value} key={value}>{value[0].toUpperCase()+value.slice(1)}</option>);
const resumeError = 'Choose or paste a resume to prepare your applications.';

function Targets({filters:f, update}:{filters:Filters, update:(next:Filters)=>void}) {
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
    <details open={!!(f.sponsorship||f.excluded||f.type||f.level||f.workplace||f.industry||f.minSalary||f.location||f.since||f.relocation)}>
      <summary>More filters</summary>
      <div className="columns">
        <label>Employment type<select {...field('type')}><option value="">Any type</option>{options(['full-time','part-time','contract','freelance','permanent','internship'])}</select></label>
        <label>Seniority<select {...field('level')}><option value="">Any level</option>{options(['entry','experienced','senior','leadership'])}</select></label>
        <label>Visa sponsorship<select {...field('sponsorship')}><option value="">Any status</option>
          {Object.entries(sponsorshipLabels).map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label>
        <label>Workplace<select {...field('workplace')}><option value="">Anywhere</option>{options(['remote','hybrid','onsite'])}</select></label>
        <label>Industry<input maxLength={100} {...field('industry')}/></label>
        <label>City or region<input maxLength={100} {...field('location')}/></label>
        <label>Minimum annual pay<input type="number" min="0" {...field('minSalary')}/></label>
        <label>Currency<input maxLength={3} pattern="[A-Za-z]{3}" required={!!f.minSalary} placeholder="CAD" {...field('currency')}/></label>
        <label>Posted since<input ref={sinceInput} type="date" {...field('since')}/></label>
        <label className="check"><input type="checkbox" checked={f.relocation} onChange={e=>update({...f,relocation:e.target.checked})}/>Relocation assistance</label>
      </div>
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
    <p>From {job.source}{job.descriptionTruncated && ' · excerpt only'}</p>
    <p className="excerpt">{job.description}</p>
  </details>;
}

export default function AutoApply({base,setBase,versions}:Props) {
  const [incoming,setIncoming] = useState(incomingFilters);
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
  const request = useRef<AbortController|null>(null);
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
    const settings = {...filters,currency:filters.currency.toUpperCase(),resumeId:resume.id};
    const next = session ?? {filters:settings,opened:[],skipped:[],waiting:[],revision:''};
    const current = new AbortController();
    request.current = current;
    const timer = window.setTimeout(()=>current.abort(),60_000);
    setWorking(true); setProblem(''); setWarning('');
    try {
      const result = await buildBatch(settings,resume.text,next,current.signal);
      if (current.signal.aborted || current !== request.current) return;
      if (!persist({...next,filters:settings,waiting:result.cards.map(card=>card.job.id)})) return;
      setFilters(settings); setBatch(result); setPaused(false);
      setBase(resume);
      if (!batch) requestAnimationFrame(()=>document.querySelector<HTMLElement>('.auto-banner')?.focus());
      if (!result.cards.length) setWarning(result.below > 0
        ? 'No checked job reached your minimum score. Lower the threshold or use a resume with more relevant evidence.'
        : 'No eligible matches in the checked listings. Adjust your filters or leave this tab open to check for updates.');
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
      if (!e.key || e.key === 'careerkit:autopilot' || e.key === 'careerkit:resumes') {
        pause(); setReview(null); setBatch(null); setProblem(otherTab);
      }
    }
    window.addEventListener('storage',sync);
    return () => { request.current?.abort(); request.current=null; window.removeEventListener('storage',sync); };
  },[]);
  useEffect(() => {
    if (!batch || paused || working || complete || review) return;
    const check = () => {
      if (!document.hidden && Date.now()-batch.scannedAt>=interval) void scan();
    };
    const timer = window.setInterval(check,60_000);
    document.addEventListener('visibilitychange',check);
    window.addEventListener('online',check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange',check);
      window.removeEventListener('online',check);
    };
  },[batch,paused,working,complete,review]);
  async function importFile(file?:File) {
    if (!file) return;
    setReading(true); setProblem('');
    try { setResume({id:'',name:file.name.slice(0,240),text:await extractResume(file)}); }
    catch (error) { setProblem(error instanceof Error ? error.message : 'Unable to read this resume.'); }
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
  function finish(card:Card,action:'opened'|'skipped',score:number|null=null) {
    if (!session || !batch || complete || paused || working || conflict() || !session.waiting.includes(card.job.id)) return otherTab;
    if (action === 'opened') {
      if (isExpired(card.job) || Date.now()-batch.scannedAt>=interval) return 'Close this draft and refresh the queue to recheck the listing.';
      if (isBlocked(card.job,readLocal('tracker',[]))) return 'This job is already in Tracker. Check its status before continuing.';
      const outcome = recordReview(card.job,resume.name,score);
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
      {session && <p className="notice">Queue paused · {session.waiting.length} waiting at last check. Resume to recheck availability and rebuild drafts. Unsaved resumes must be added again.</p>}
      <fieldset disabled={working||reading} className="auto-grid">
        <Targets filters={filters} update={setFilters}/>
        <section className="panel auto-resume">
          <h2><FileText size={19}/> Your resume</h2>
          {!!versions.length && <label>Saved resume<select value={resume.id} onChange={e => setResume(versions.find(v=>v.id===e.target.value)??{id:'',name:'',text:''})}>
            <option value="">Use another resume</option>{versions.map(v=><option value={v.id} key={v.id}>{v.name}</option>)}</select></label>}
          <label>Import PDF, DOCX or TXT · up to 5 MB<input type="file" accept=".pdf,.docx,.txt" disabled={reading||working} onChange={e=>{ void importFile(e.target.files?.[0]); e.target.value=''; }}/></label>
          <label>Resume for review queue<textarea rows={6} maxLength={100000} value={resume.text} disabled={reading||working}
            onChange={e=>setResume({id:'',name:'',text:e.target.value})} placeholder="Paste your standard resume here"/></label>
          <p className="muted"><LockKeyhole size={14}/> Filters and queue IDs stay in this browser. Drafts and pasted text stay in memory. Checks run while this tab is open and visible.</p>
          <button className="primary" disabled={reading||working}><Zap size={16}/>{session?'Resume':'Start review queue'}</button>
          {session && <button type="button" onClick={()=>reset(true)}>Clear queue</button>}
        </section>
      </fieldset>
    </form>}
    {working && <p role="status" className="notice">Checking listings and preparing documents on this device… <button onClick={pause}>Cancel</button></p>}
    {problem && <p role="alert">{problem}</p>}
    {session && !setup && <div className="auto-results">
      <div className="auto-banner panel" tabIndex={-1}>
        <div><h2>{complete?'Queue complete':paused?'Queue paused':'Review queue'}</h2>
          <p>{ready.length} ready · {session.opened.length} opened · {session.skipped.length} skipped</p>
          <p className="muted">{countries.get(filters.country)} · {roleOptions.find(([key])=>key===filters.role)?.[1] || 'All roles'} · Minimum match {filters.minMatch}%</p>
        </div>
        <div className="actions">
          {!complete && <button disabled={working} onClick={()=>paused?void scan():pause()}>{paused?<><Play size={14}/> Resume</>:<><Pause size={14}/> Pause</>}</button>}
          {!complete && !paused && <button disabled={working} onClick={()=>void scan()}><RefreshCw size={14}/> Refresh queue</button>}
          <button disabled={working} onClick={()=>reset(false)}>{complete?'New queue':'Edit preferences'}</button>
          <button onClick={()=>reset(true)}>Clear queue</button>
        </div>
      </div>
      {complete && <div className="panel"><CheckCircle2 size={18}/> Review finished. Record employer confirmations or uncertain submissions in <a href="/application-tracker/">Tracker <ArrowRight size={14}/></a>.</div>}
      {batch && !complete && <>
        <p className="muted auto-count">{batch.scanned} listings scanned · {batch.checked} of {batch.candidates} candidates checked in detail · {batch.total} eligible at last check · {batch.hidden} duplicates or active applications excluded</p>
        <p className="muted">Feed updated {new Date(batch.refreshed).toLocaleString()}. {paused?'Checks paused.':'Checks every 15 minutes while visible.'} {batch.checked<batch.candidates && 'Each pass checks up to five pages of likely matches.'}</p>
        {batch.delayed && <p className="notice">Some sources may be delayed. Check availability before applying.</p>}
        {warning && <p role="status" className="panel">{warning}</p>}
        {ready.map(card=><article key={card.job.id} className="panel auto-card">
          <div className="auto-line"><div><h3>{card.job.title}</h3><p>{card.job.company} · {card.job.location || 'Check location'} · <a href={safeHttps(card.job.applyUrl)} rel="noopener noreferrer" target="_blank">{card.job.source}</a></p></div>
            <strong className="auto-score">{card.score===null?'Unscored':card.score+'% match'}</strong></div>
          <p className="auto-skills">{card.matched.length ? 'In your resume · '+card.matched.slice(0,6).join(', ') : 'Check the role requirements manually.'}</p>
          {!!card.gaps.length && <p className="muted">Check before applying · {card.gaps.slice(0,5).join(', ')}</p>}
          <Evidence card={card}/>
          <div className="actions"><button className="primary" disabled={paused||working} onClick={()=>{
            if (isExpired(card.job) || isBlocked(card.job,readLocal('tracker',[]))) {setProblem('This listing has expired or is already in Tracker. Refresh the queue.');return;}
            setReview(card);
          }}>Review <ArrowRight size={15}/></button>
          <button disabled={paused||working} onClick={()=>setProblem(finish(card,'skipped'))}>Skip</button></div>
        </article>)}
      </>}
    </div>}
    {review && <Apply job={review.job} versions={versions} base={resume} setBase={setBase} close={()=>setReview(null)}
      tracked={false} prepared={{draft:review.draft,score:review.score,onOpen:score=>finish(review,'opened',score)}}/>}
  </section>;
}
