import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowRight, Bookmark, Clock3, MapPin, ChevronDown, RefreshCw, SlidersHorizontal, ArrowUpRight, BriefcaseBusiness, FileText, Globe2, LayoutDashboard, Moon, Search, Shield, Sun, Mic, Calculator, Puzzle, ListChecks } from 'lucide-react';
import { countries, matchesJob, safeHttps, sponsorshipLabels, isExpired, postedTime, roleOptions, testingMention, testingQuery } from './lib/jobs.mjs';
import { activeSponsors } from './lib/sponsors.mjs';
import { indexMatcher } from './lib/scoring.mjs';
import { download, readLocal, saveLocal } from './lib/local.mjs';
import './style.css';
import './discovery.css';

const Apply = lazy(() => import('./apply'));
const dateOptions = [['','Any time'],['1','Last 24 hours'],['3','Last 3 days'],['7','Last 7 days'],['30','Last 30 days']];
function postedLabel(timestamp:number, now:number) {
  const hours = Math.floor((now - timestamp) / 3_600_000);
  if (!Number.isFinite(hours) || hours < 0) return '';
  if (!hours) return 'Under 1h ago';
  return hours < 24 ? hours + 'h ago' : Math.floor(hours / 24) + 'd ago';
}
function SourceLink({ job }) {
  return safeHttps(job.applyUrl) ? <a href={safeHttps(job.applyUrl)} rel="noopener noreferrer" target="_blank">{job.source} <ArrowUpRight size={13}/></a> : job.source;
}

const Tools = lazy(() => import('./tools'));
const privacy = 'Your personal career data stays on your device until you choose to share it with an employer.';
const tools = [
  ['/resume-tools', 'Resume Tools', 'Create a resume or compare it with a job description.', FileText],
  ['/interview-preparation', 'Interview Preparation', 'Practice role-specific questions and structure your answers.', Mic],
  ['/salary-tools', 'Salary Tools', 'Convert pay rates and compare offers.', Calculator],
  ['/application-tracker', 'Application Tracker', 'Keep applications and follow-ups together.', LayoutDashboard],
  ['/autofill-extension', 'Autofill Extension', 'Fill reviewed fields and attach documents on compatible forms.', Puzzle],
  ['/autopilot', 'Autopilot', 'Organize a local queue and take applications through review.', ListChecks],
] as const;

const path = location.pathname.replace(/\/+$/, '') || '/';
const segment = path.startsWith('/jobs/') ? path.split('/')[2] : 'worldwide';
const isHome = path === '/';
const isJobs = isHome || path === '/jobs' || path.startsWith('/jobs/');
type Feed = {
  release:string, refreshed:string, newestPosted?:string, sourceChecks?:Record<string,string>, failedSources?:string[],
  segments:Record<string,string[]>, indexes:Record<string,string>
};
type Region = { feed:Feed, key:string, page:number, jobs:any[], index:any[] | null };
const feedFile = /^[a-f0-9]{24}\/[a-z0-9-]+\.json$/;
// Older browsers can still cancel on navigation even without timeout composition.
function feedSignal(signal:AbortSignal) {
  return typeof AbortSignal.any === 'function' && typeof AbortSignal.timeout === 'function'
    ? AbortSignal.any([signal,AbortSignal.timeout(20_000)]) : signal;
}
function validFeed(feed:Feed) {
  return /^[a-f0-9]{24}$/.test(feed?.release) && Number.isFinite(postedTime(feed.refreshed))
    && feed.segments?.worldwide?.length && Object.entries(feed.segments).every(([key, files]) =>
      Array.isArray(files) && (!files.length || feed.indexes?.[key] === feed.release + '/' + key + '-search.json')
      && files.every((file, i) => file === feed.release + '/' + key + '-' + (i+1) + '.json'));
}
async function getFeedFile(path: string, signal?: AbortSignal) {
  if (!feedFile.test(path)) throw new Error('Invalid feed path.');
  const response = await fetch('/feed/' + path, { signal:signal ? feedSignal(signal) : undefined });
  if (!response.ok) throw new Error('Unable to load this feed page.');
  const entries = await response.json();
  if (!Array.isArray(entries) || !entries.length || !entries.every(job =>
    job?.id && ['title','company','location','source'].every(field => typeof job[field] === 'string')
    && typeof job.sponsorship?.status === 'string' && safeHttps(job.applyUrl)
    && (path.endsWith('-search.json') ? feedFile.test(job.detailPath) && job.detailPath.startsWith(path.slice(0,25)) : typeof job.description === 'string')
  )) throw new Error('Invalid feed page.');
  return entries;
}
async function getRegion(feed:Feed, key:string, indexed:boolean, signal:AbortSignal):Promise<Region> {
  const file = feed.segments[key]?.[0];
  const [jobs,index] = await Promise.all([
    file ? getFeedFile(file,signal) : [],
    file && indexed ? getFeedFile(feed.indexes[key],signal) : null,
  ]);
  return { feed, key, jobs, index, page:0 };
}
function FeedTime({ value }:{value:string}) {
  const date = new Date(postedTime(value));
  return <time dateTime={date.toISOString()} title={date.toLocaleString()}>
    {date.toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}
  </time>;
}

function App() {
  const [theme, setTheme] = useState(() => readLocal('theme', 'light'));
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    saveLocal('theme', theme);
  }, [theme]);
  return <>
    <a className="skip" href="#main" onClick={() => document.getElementById('main')?.focus()}>Skip to content</a>
    <header><div className="wrap header">
      <a className="logo" href="/" aria-label="CareerKit home"><span><BriefcaseBusiness size={21}/></span>CareerKit</a>
      <nav aria-label="Main navigation">
        <a href="/jobs">Find Jobs</a><a href="/jobs/sponsorship">Sponsorship Jobs</a>
        <a href="/resume-tools">Resume Tools</a><a href="/application-tracker">Tracker</a>
        <details className="nav-more"><summary>More</summary><div>
          <a href="/interview-preparation">Interview Preparation</a><a href="/salary-tools">Salary Tools</a><a href="/career-profile">Career Profile</a>
          <a href="/autofill-extension">Autofill Extension</a><a href="/autopilot">Autopilot</a><a href="/career-resources">Career Resources</a>
          <a href="/about">About</a><a href="/privacy">Privacy Policy</a><a href="/faq">FAQ</a><a href="/contact">Contact</a><a href="/sponsor-us">Sponsor Us</a>
        </div></details>
      </nav>
      <a className="get-extension" href="/autofill-extension"><Puzzle size={16}/> Get extension</a>
      <button className="icon" aria-label={theme === 'light' ? 'Use dark mode' : 'Use light mode'} onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme === 'light' ? <Moon size={19}/> : <Sun size={19}/>}</button>
    </div></header>
    <main id="main" tabIndex={-1}>
      {isJobs ? <Jobs/> : <Suspense fallback={<p className="wrap">Loading career tool…</p>}><Tools path={path}/></Suspense>}
      {isHome && <section className="wrap toolkit" id="tools"><h2>Your career toolkit</h2>
        <div className="tool-grid">{tools.map(([href, name, description, Icon]) => <a className="tool-card" key={href} href={href}><Icon size={23}/><h3>{name}</h3><p>{description}</p><ArrowUpRight size={16}/></a>)}</div>
      </section>}
      {isHome && <section className="wrap resource-home"><a href="/career-resources">Application writing tools and career resources <ArrowUpRight size={15}/></a></section>}
      {isJobs && activeSponsors(isHome ? 'home' : 'jobs').map(sponsor => <aside className="wrap panel" key={sponsor.name} aria-label="Sponsored">
        <p>Sponsored</p><a href={safeHttps(sponsor.url)} rel="sponsored noopener noreferrer" target="_blank"><img width="90" src={sponsor.logo} alt=""/> {sponsor.name}</a><p>{sponsor.description}</p>
      </aside>)}
    </main>
    <footer><div className="wrap footer"><div><a className="logo" href="/">CareerKit</a><p>{privacy}</p></div>
      <nav aria-label="Career tools">{tools.map(([href, name]) => <a key={href} href={href}>{name}</a>)}<a href="/career-profile">Career Profile</a></nav>
      <nav aria-label="About CareerKit"><a href="/career-resources">Career Resources</a><a href="/about">About</a><a href="/privacy">Privacy Policy</a><a href="/faq">FAQ</a><a href="/contact">Contact</a><a href="/sponsor-us">Sponsor Us</a></nav>
    </div></footer>
  </>;
}

function Jobs() {
  const [country, setCountry] = useState(countries.has(segment) ? segment : 'worldwide');
  const defaults = { role:'', days:'', query: '', workplace: segment === 'remote' ? 'remote' : '', sponsorship: '', type: '', level: '', location: '', industry: '', since: '', relocation: false, minSalary: '', currency: '' };
  const [filter, updateFilter] = useState(defaults);
  const [now,setNow] = useState(Date.now);
  const [count,setCount] = useState(40);
  const [applying,setApplying] = useState<any>(null);
  const [base,setBase] = useState<{id:string, name:string, text:string}|null>(null);
  const [opening,setOpening] = useState('');
  const detail = useRef<HTMLElement>(null);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()),60_000);
    return () => clearInterval(timer);
  }, []);
  const [snapshot, setSnapshot] = useState<Region | null>(null);
  const [pending, setPending] = useState<Feed | null>(null);
  const [checking,setChecking] = useState(false);
  const [feedStatus,setFeedStatus] = useState('');
  const [feedError,setFeedError] = useState('');
  const checkRequest = useRef<AbortController | null>(null);
  const [more,setMore] = useState(false);
  const [loading,setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const currentSearch = useRef<AbortController | null>(null);
  const detailRequest = useRef<AbortController | null>(null);
  const [error, setError] = useState('');
  const [selection, setSelection] = useState<any>(null);
  const [saved, setSaved] = useState<any[]>(() => readLocal('saved', []));
  const [recent, setRecent] = useState<any[]>(() => readLocal('recent', []));
  const [list, setList] = useState('feed');
  const [versions] = useState<any[]>(() => readLocal('resumes', []));
  const [version, setVersion] = useState('');
  const [excluded, setExcluded] = useState('');
  const [queueLimit, setQueueLimit] = useState(5);
  const [minMatch, setMinMatch] = useState('');
  const selectedResume = versions.find(item => item.id === version);
  const indexScore = React.useMemo(() => selectedResume ? indexMatcher(selectedResume.text) : null, [selectedResume]);
  const filteredMatch = (job: any) => {
    if (!indexScore || !minMatch) return true;
    const score = indexScore(job.skills ?? []);
    return score !== null && score >= Number(minMatch);
  };
  function handoff(key: string, value: string, path: string) {
    try { sessionStorage.setItem('careerkit:' + key, value); location.assign(path); }
    catch { setError('This browser blocked the local handoff.'); }
  }
  const key = country !== 'worldwide' ? country : ['remote', 'sponsorship'].includes(segment) ? segment : 'worldwide';
  const manifest = snapshot?.feed;
  const region = snapshot?.key === key ? snapshot : null;
  const jobs = region?.jobs ?? [];
  const page = region?.page ?? 0;
  const files = manifest?.segments[key] ?? [];
  const searchResults = region?.index;
  const busy = loading || more || (!region && !feedError);
  function set(name:string, value:string|boolean) {
    setError('');
    updateFilter(previous => ({ ...previous, [name]: value,
      ...(name === 'currency' ? {minSalary:''} : {}),
      ...(name === 'since' ? { days:'' } : name === 'days' ? { since:'' } : {}) }));
    setCount(40);
  }
  function reset(keepCountry = false) {
    if (!keepCountry) setCountry(countries.has(segment) ? segment : 'worldwide');
    updateFilter(defaults);
    setExcluded(''); setMinMatch(''); setVersion(''); setCount(40);
  }
  const check = React.useCallback(async (manual = false) => {
    if (checkRequest.current) return;
    const controller = new AbortController();
    checkRequest.current = controller;
    setNow(Date.now()); setChecking(true); setFeedStatus(''); setFeedError('');
    try {
      const response = await fetch('/feed/index.json', { cache:'no-cache', signal:feedSignal(controller.signal) });
      if (!response.ok) throw new Error();
      const next:Feed = await response.json();
      if (controller.signal.aborted) return;
      if (!validFeed(next)) throw new Error();
      if (!manifest || postedTime(next.refreshed) > postedTime(manifest.refreshed)) {
        setPending(current => current && postedTime(current.refreshed) > postedTime(next.refreshed) ? current : next);
      } else if (!region) setPending(manifest);
      else if (manual) setFeedStatus('No newer feed available.');
    } catch {
      if (!controller.signal.aborted) setFeedError(region ? 'Could not check for updates. Showing the previous feed.' : 'The public job feed could not be loaded.');
    } finally {
      if (!controller.signal.aborted) { setChecking(false); checkRequest.current = null; }
    }
  }, [manifest,!!region]);
  useEffect(() => {
    if (!manifest) void check();
    const visible = () => { if (!document.hidden) void check(); };
    const restored = (event:PageTransitionEvent) => { if (event.persisted) visible(); };
    const timer = setInterval(visible, 15 * 60_000);
    document.addEventListener('visibilitychange',visible);
    window.addEventListener('online',visible);
    window.addEventListener('pageshow',restored);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange',visible);
      window.removeEventListener('online',visible);
      window.removeEventListener('pageshow',restored);
      checkRequest.current?.abort(); checkRequest.current = null; setChecking(false);
    };
  }, [check]);
  useEffect(() => {
    if (region) setFeedError('');
    if (!region && manifest) setPending(current => current ?? manifest);
    setSearching(false); setMore(false); setCount(40); setSelection(null); setOpening(''); setError('');
    return () => { currentSearch.current?.abort(); detailRequest.current?.abort(); };
  }, [key]);
  const priorApplications = readLocal('tracker', []);
  const exclusions = new Set(excluded.split(',').map(value => value.trim().toLowerCase()).filter(Boolean));
  const alreadyTracked = (job: any) => priorApplications.some((record: any) => (record.url && record.url === job.applyUrl)
    || [record.title, record.company].every((value, index) => value?.trim().toLowerCase() === [job.title, job.company][index].trim().toLowerCase()));
  const candidates = (list === 'saved' ? saved : list === 'recent' ? recent : searchResults ?? jobs)
    .filter(job => (list !== 'feed' || !isExpired(job,now))
      && (list === 'feed' || country === 'worldwide' || job.countries?.includes(country))
      && (segment !== 'sponsorship' || ['available', 'conditional'].includes(job.sponsorship.status)));
  const resultsFor = (criteria:typeof filter) => candidates.filter(job =>
    !exclusions.has(job.company.toLowerCase()) && matchesJob(job, criteria, now) && filteredMatch(job));
  const filtered = resultsFor(filter);
  const queryKind = testingQuery(filter.query);
  const noMatches = list === 'feed' && !filtered.length && !!searchResults && !busy && !searching;
  const testingSearch = noMatches && (!filter.role || filter.role === 'qa') &&
    (queryKind === 'qa' || queryKind === 'sdet' || (!filter.query.trim() && filter.role === 'qa'));
  // Broader searches are opt-in. Keep date, sponsorship and personal filters.
  const related = { ...filter, query:'software testing', role:'' };
  const relatedCount = testingSearch ? resultsFor(related).length : 0;
  const place = country === 'worldwide' ? 'worldwide' : 'in ' + countries.get(country);
  function broaden(worldwide:boolean, next:typeof filter) {
    if (worldwide) setCountry('worldwide');
    updateFilter(next); setCount(40); setSelection(null);
  }
  const rows = list === 'feed' && searchResults ? filtered.slice(0,count) : filtered;
  const active = selection && rows.some(job => job.id === selection.id) ? selection : null;
  const highlighted = active ?? (rows[0]?.detailPath ? jobs.find(job => job.id === rows[0].id) : rows[0]);
  useEffect(() => { if (detail.current) detail.current.scrollTop = 0; }, [highlighted?.id]);
  const expired = highlighted && isExpired(highlighted,now);
  const stale = manifest && now - postedTime(manifest.refreshed) > 4 * 3_600_000;
  const newest = manifest?.newestPosted ?? (key === 'worldwide' ? jobs[0]?.posted : undefined);
  const failedSources = Array.isArray(manifest?.failedSources) ? manifest.failedSources.filter(name => typeof name === 'string') : [];
  const heading = segment === 'sponsorship' ? 'Visa sponsorship jobs' : segment === 'remote' ? 'Remote jobs'
    : countries.has(segment) && segment !== 'worldwide' && country !== 'worldwide' ? 'Jobs in ' + countries.get(country) : 'Find jobs';
  // Fetch the compact regional index, never the selected filters or a resume.
  const needsIndex = Boolean(excluded || minMatch || Object.entries(filter).some(([field,value]) => value !== defaults[field]));
  // An application or selected detail belongs to its original feed. Keep it
  // intact until the user closes it or deliberately returns to the results.
  const hold = Boolean(applying || opening || (list === 'feed' && active));
  const target = hold || more ? null : pending;
  const indexed = Boolean(needsIndex || searchResults || searching);
  useEffect(() => {
    if (!target) return;
    const controller = new AbortController();
    setLoading(true); setFeedError('');
    getRegion(target,key,indexed,controller.signal).then(next => {
      if (controller.signal.aborted) return;
      currentSearch.current?.abort(); setSearching(false);
      setSnapshot(next); setPending(null); setNow(Date.now()); setError('');
      if (list === 'feed') setSelection(null);
      if (manifest && target !== manifest) setFeedStatus('Feed updated.');
    }).catch(() => {
      if (controller.signal.aborted) return;
      setPending(null);
      setFeedError(region ? 'Could not load the updated feed. Showing the previous results.' : 'This page of listings could not be loaded.');
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { controller.abort(); setLoading(false); };
  }, [target,key,indexed]);
  useEffect(() => {
    if (!more || !region) return;
    const file = files[page+1];
    const controller = new AbortController();
    setError('');
    getFeedFile(file,controller.signal).then(incoming => {
      if (controller.signal.aborted) return;
      setSnapshot(previous => previous && { ...previous, page:page+1,
        jobs:[...new Map([...previous.jobs, ...incoming].map(job => [job.id, job])).values()] });
    }).catch(() => {
      if (!controller.signal.aborted) { setError('This page of listings could not be loaded.'); void check(); }
    }).finally(() => { if (!controller.signal.aborted) setMore(false); });
    return () => controller.abort();
  }, [more,manifest,key]);
  useEffect(() => {
    if (!needsIndex || !region || list !== 'feed' || searchResults || target || searching || error) return;
    const timer = setTimeout(() => { void completeSearch(false); }, 180);
    return () => clearTimeout(timer);
  }, [needsIndex,manifest,list,key,searchResults,target,searching,error]);
  async function completeSearch(explicit = true) {
    if (explicit) {
      document.getElementById('results')?.scrollIntoView();
      setList('feed'); setCount(40); setNow(Date.now());
    }
    if (!region || searching) return;
    setError('');
    const index = manifest?.indexes?.[key];
    if (!index || searchResults) return;
    currentSearch.current?.abort();
    const controller = new AbortController();
    currentSearch.current = controller;
    setSearching(true);
    try {
      const rows = await getFeedFile(index, controller.signal);
      if (!controller.signal.aborted) setSnapshot(current => current && { ...current, index:rows });
    } catch {
      if (!controller.signal.aborted) {
        setError('The search index could not load. You can still browse the listings already displayed.');
        void check();
      }
    } finally {
      if (!controller.signal.aborted) setSearching(false);
    }
  }
  async function choose(job: any, apply = false) {
    setOpening(job.id); setError('');
    detailRequest.current?.abort();
    if (job.detailPath) {
      const controller = new AbortController();
      detailRequest.current = controller;
      setSelection(null);
      try {
        const rows = await getFeedFile(job.detailPath, controller.signal);
        if (controller.signal.aborted) return;
        const details = rows.find(row => row.id === job.id);
        if (!details) throw new Error();
        job = details;
      } catch {
        if (!controller.signal.aborted) { setOpening(''); setError('This job detail could not be loaded.'); void check(); }
        return;
      }
    }
    setOpening('');
    if (!apply || !matchMedia('(max-width: 820px)').matches) setSelection(job);
    if (apply && !isExpired(job)) setApplying(job);
    else requestAnimationFrame(() => {
      const panel = detail.current;
      if (!panel) return;
      panel.scrollTop = 0;
      if (matchMedia('(max-width: 820px)').matches) {panel.focus(); panel.scrollIntoView({block:'start'});}
    });
    const next = [job, ...recent.filter(item => item.id !== job.id)].slice(0, 30);
    setRecent(next); saveLocal('recent', next);
  }
  async function toggleSave(job: any) {
    if (job.detailPath && !saved.some(item => item.id === job.id)) {
      try {
        const rows = await getFeedFile(job.detailPath);
        const details = rows.find(row => row.id === job.id);
        if (!details) throw new Error();
        job = details;
      } catch { setError('Could not load this listing to save a copy.'); void check(); return; }
    }
    const next = saved.some(item => item.id === job.id) ? saved.filter(item => item.id !== job.id) : [...saved, job];
    if (saveLocal('saved', next)) setSaved(next);
    else setError('Your browser could not save this job locally.');
  }
  return <>
    <section className={isHome ? 'hero' : 'hero compact'}>
      <div className="wrap hero-content">
        {isHome && <img className="globe-art" src="/orbit.svg" alt="" width="510" height="320"/>}
        <div className="eyebrow"><Globe2 size={15}/> WORLDWIDE JOB DISCOVERY</div>
        <h1>{isHome ? <>Your Career. <em>Zero Cost.</em></> : heading}</h1>
        <p>{isHome ? 'Find remote jobs worldwide. Tailor your resume and cover letter for each role, free and without an account.' : 'Browse remote jobs from supported public sources. Search and filters run on your device.'}</p>
        <form className="search" onSubmit={event => { event.preventDefault(); void completeSearch(); }}>
          <label className="query"><Search size={20}/><input aria-label="Job title, skill, or company" placeholder="Job title, skill, or company" value={filter.query} onChange={event => set('query', event.target.value)}/></label>
          <label className="country"><Globe2 size={19}/><select aria-label="Country" value={country} onChange={event => setCountry(event.target.value)}>{[...countries].map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
          <button className="primary">Search jobs <ArrowRight size={17}/></button>
        </form>
        <div className="quick">
          <label><BriefcaseBusiness size={15}/><select aria-label="Job role" value={filter.role} onChange={e => set('role',e.target.value)}><option value="">All roles</option>{roleOptions.map(([id,name]) => <option key={id} value={id}>{name}</option>)}</select><ChevronDown size={14}/></label>
          <label><Clock3 size={15}/><select aria-label="Date posted" value={filter.days} onChange={e => set('days',e.target.value)}>{dateOptions.map(([id,name]) => <option key={id} value={id}>{name}</option>)}</select><ChevronDown size={14}/></label>
          <button aria-pressed={filter.workplace === 'remote'} onClick={() => set('workplace', filter.workplace === 'remote' ? '' : 'remote')}>Remote</button><a href="/jobs/sponsorship">Visa sponsorship <ArrowUpRight size={15}/></a>
          {needsIndex && <button className="clear-filters" onClick={() => reset()}>Reset</button>}</div>
      </div>
    </section>
    <section className="wrap results" id="results">
      <div className="results-heading"><div className="feed-heading">
        <div className="feed-title"><h2>{isHome ? 'Latest jobs' : 'Job listings'}</h2>
          <button disabled={checking || loading} onClick={() => void check(true)}><RefreshCw size={14}/> {checking || loading ? 'Checking…' : 'Check for updates'}</button>
        </div>
        <div className="muted refresh">
          {manifest ? <>
            <span><Clock3 size={14}/> Last refreshed <FeedTime value={manifest.refreshed}/></span>
            {Number.isFinite(postedTime(newest)) && <span>Newest worldwide post <FeedTime value={newest}/></span>}
          </> : busy ? 'Checking feed…' : 'Feed unavailable.'}
        </div>
        <details className="feed-sources">
          <summary>Scheduled updates · Source delays</summary>
          <p>CareerKit aims to check for new jobs every two hours. Jobicy delays postings by 3 hours and Remotive by 24 hours. Timing varies for other sources.</p>
          {Object.entries(manifest?.sourceChecks ?? {}).filter(([,value]) => Number.isFinite(postedTime(value))).map(([source,value]) =>
            <div key={source}>{source} last checked <FeedTime value={value}/></div>)}
        </details>
      </div>
        <div className="switches">{[['feed', 'Listings'], ['saved', 'Saved'], ['recent', 'Recently viewed']].map(([id, label]) => <button key={id} aria-pressed={list === id} onClick={() => { detailRequest.current?.abort(); setOpening(''); setList(id); setSelection(null); }}>{label}</button>)}</div>
      </div>
      <div role="status" className="feed-status">
        {stale && <p className="feed-stale">Listings may be stale. The last successful refresh was over four hours ago.</p>}
        {!!failedSources.length && <p className="feed-stale">Could not refresh {failedSources.join(', ')}. Showing the last available listings from those sources.</p>}
        {feedError || feedStatus}
        {hold && pending && !applying && !opening && <div className="notice">An updated feed is available. <button onClick={() => setSelection(null)}>Refresh listings</button></div>}
      </div>
      <div className="filter-bar">
      <details className="filters"><summary><SlidersHorizontal size={15}/> More filters</summary><div className="fields">
        <label>Workplace<select value={filter.workplace} onChange={event => set('workplace', event.target.value)}>{['', 'remote', 'hybrid', 'onsite'].map(item => <option key={item} value={item}>{item || 'Any workplace'}</option>)}</select></label>
        <label>Sponsorship<select value={filter.sponsorship} onChange={event => set('sponsorship', event.target.value)}><option value="">Any status</option>{Object.entries(sponsorshipLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label>Employment type<select value={filter.type} onChange={event => set('type', event.target.value)}>{['', 'full-time', 'part-time', 'contract', 'freelance', 'permanent', 'internship'].map(item => <option key={item} value={item}>{item || 'Any type'}</option>)}</select></label>
        <label>Seniority<select value={filter.level} onChange={event => set('level', event.target.value)}>{['', 'entry', 'experienced', 'senior', 'leadership'].map(item => <option key={item} value={item}>{item || 'Any level'}</option>)}</select></label>
        <label>City, province or state<input value={filter.location} onChange={event => set('location', event.target.value)}/></label>
        <label>Industry<input value={filter.industry} onChange={event => set('industry', event.target.value)}/></label>
        <label>Annual salary currency<input value={filter.currency} maxLength={3} placeholder="USD, CAD, EUR…" onChange={e => set('currency',e.target.value.toUpperCase())}/></label>
        <label>Minimum annual pay<input type="number" min="0" disabled={filter.currency.length !== 3} value={filter.minSalary} onChange={e => set('minSalary',e.target.value)}/></label>
        <label>Posted since<input type="date" value={filter.since} onChange={event => set('since', event.target.value)}/></label>
        <label className="check"><input type="checkbox" checked={filter.relocation} onChange={event => set('relocation', event.target.checked)}/> Relocation assistance</label>
        <label>Exclude companies (comma separated)<input value={excluded} onChange={event => setExcluded(event.target.value)} /></label>
        {!!versions.length && <><label>Resume version for local filtering<select value={version} onChange={event => {setBase(null); setVersion(event.target.value);}}><option value="">No resume selected</option>{versions.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label>Minimum estimated match (%)<input disabled={!selectedResume} type="number" min="0" max="100" value={minMatch} onChange={event => setMinMatch(event.target.value)}/></label></>}
      </div></details>
      {list === 'feed' && !!filtered.length && <details className="filters"><summary><ListChecks size={16}/> Export a local review queue</summary>
        <p>Export the first matching jobs, excluding positions already tracked. Check each source listing before applying.</p>
        <div className="actions"><label>Maximum jobs<input type="number" min="1" max="10" value={queueLimit || ''} onChange={event => setQueueLimit(Number(event.target.value))}/></label>
        <button disabled={!Number.isInteger(queueLimit) || queueLimit < 1 || queueLimit > 10 || !filtered.some(job => safeHttps(job.applyUrl) && !alreadyTracked(job))}
          onClick={() => {
            const jobs = filtered.filter(job => safeHttps(job.applyUrl) && !alreadyTracked(job)).slice(0, queueLimit).map(job => ({ title:job.title, url:job.applyUrl }));
            download('careerkit-review-queue.json', JSON.stringify({ version:1, jobs }), 'application/json');
          }}>Export selected search results</button></div>
      </details>}
        <span className="muted results-count" role="status">{searching || opening || busy ? 'Loading…' : list === 'feed' && !searchResults ? rows.length + ' loaded' : filtered.length + (filtered.length === 1 ? ' result' : ' results')}</span>
      </div>
      {error && <p role="alert">{error}</p>}
      {list === 'feed' && !!filtered.length && queryKind === 'mentions' && <p className="testing-note">Showing QA roles and jobs that mention software testing. Check each title and description for the main responsibilities.</p>}
      <div className="job-layout">
        <div className="job-list">
          {rows.map(job => <article className={'job' + (highlighted?.id === job.id ? ' current' : '')} key={job.id}>
            <div className="company-icon" aria-hidden="true">{job.company.slice(0, 2).toUpperCase()}</div>
            <div className="job-body">
              <p className="company">{job.company}</p>
              <h3><button className="job-title" data-job-id={job.id} onClick={() => void choose(job)}>{job.title}</button></h3>
              <p><MapPin size={14}/> {job.location || 'Location unspecified'}</p>
              {queryKind === 'mentions' && testingMention(job) && <p className="testing-mention">Mentions “{testingMention(job)}”</p>}
              <div className="tags">{[job.workplace,job.type,job.salaryText].filter(Boolean).map(tag => <span key={tag}>{tag}</span>)}{['available', 'conditional'].includes(job.sponsorship.status) && <span>Visa sponsorship · {sponsorshipLabels[job.sponsorship.status]}</span>}</div>
            </div>
            <button className="save" aria-label={saved.some(item => item.id === job.id) ? 'Saved' : 'Save'} aria-pressed={saved.some(item => item.id === job.id)} onClick={() => void toggleSave(job)}><Bookmark size={19}/></button>
            <div className="job-foot">
              <span>{isExpired(job,now) ? 'Expired' : postedLabel(postedTime(job.posted),now) || 'Date unconfirmed'} · <SourceLink job={job}/></span>
              {!isExpired(job,now) && <button className="apply-card" disabled={opening === job.id} onClick={() => void choose(job,true)}>Apply <ArrowRight size={14}/></button>}
            </div>
          </article>)}
          {(busy || searching) && list === 'feed' && <p role="status">Loading listings…</p>}
          {noMatches && <div className="empty search-empty">
            <Search size={22} aria-hidden="true"/>
            <h3>No matches{filter.query.trim() && <> for “{filter.query.trim()}”</>} {place}</h3>
            <p>{candidates.length === 1 ? '1 listing' : candidates.length + ' listings'} in this feed. CareerKit covers selected remote job boards. Other employers may have openings.</p>
            <div className="suggestions">
              {!!relatedCount && <button className="primary" onClick={() => broaden(false, related)}>
                Explore {relatedCount} related {relatedCount === 1 ? 'job' : 'jobs'} {place} <ArrowRight size={15}/>
              </button>}
              {!!relatedCount && <small>Includes roles that mention software testing alongside other responsibilities.</small>}
              {testingSearch && (country !== 'worldwide' || !!filter.query.trim()) &&
                <button onClick={() => broaden(true, { ...filter, query:'', role:'qa' })}>Search QA &amp; testing worldwide <Globe2 size={15}/></button>}
              {!testingSearch && country !== 'worldwide' &&
                <button onClick={() => broaden(true, filter)}>Search worldwide <Globe2 size={15}/></button>}
              {!!candidates.length && <button onClick={() => reset(true)}>{candidates.length === 1 ? 'View 1 listing' : 'Browse all ' + candidates.length + ' jobs'} {place}</button>}
              {country === 'canada' && <a href="https://www.canada.ca/en/services/jobs.html" target="_blank" rel="noopener noreferrer">Find more jobs on Canada.ca <ArrowUpRight size={15}/></a>}
            </div>
          </div>}
          {!filtered.length && !busy && !searching && list !== 'feed' && <div className="empty"><BriefcaseBusiness/><h3>{list === 'saved' ? 'No saved jobs' : 'No recently viewed jobs'}</h3><p>Jobs you select will appear here.</p></div>}
          {!filtered.length && !busy && !searching && list === 'feed' && region && !searchResults && !files.length && <div className="empty"><BriefcaseBusiness/><h3>No jobs in this feed</h3><p>Try Worldwide or check back after the next refresh.</p></div>}
          {rows.length < filtered.length && <button className="load" onClick={() => setCount(count+40)}>Show more matches</button>}
          {list === 'feed' && region && !busy && !searchResults && page + 1 < files.length && <button className="load" onClick={() => setMore(true)}>Load more listings</button>}
        </div>
        <aside className={'detail' + (active ? ' visible' : '')} tabIndex={-1} ref={detail} aria-label="Job details">{highlighted ? <>
          <button className="back-to-list" onClick={() => {
            const title = Array.from(document.querySelectorAll<HTMLButtonElement>('.job-title')).find(element => element.dataset.jobId === highlighted.id);
            setSelection(null); requestAnimationFrame(() => { title?.focus(); title?.scrollIntoView({block:'center'}); });
          }}>Back to results</button>
          <div className="detail-top"><span>{highlighted.company}</span><SourceLink job={highlighted}/></div>
          <h3>{highlighted.title}</h3><p><MapPin size={15}/> {highlighted.location || 'Check location eligibility'} · {highlighted.remoteEligibility === 'worldwide' ? 'Worldwide remote' : highlighted.remoteEligibility === 'restricted' ? 'Location restricted' : 'Check eligibility with employer'}</p>
          {expired ? <p role="status">This listing has expired.</p> : <button className="primary" onClick={() => void choose(highlighted,true)}>Apply with CareerKit <ArrowRight size={16}/></button>}
          <p className="muted">Prepare a resume and cover letter here. Review and submit on the employer site.</p>
          <p>{[highlighted.type, highlighted.level, highlighted.salaryText].filter(Boolean).join(' · ')}</p>
          {!!highlighted.skills?.length && <p>Skills mentioned · {highlighted.skills.join(', ')}</p>}
          {Number.isFinite(postedTime(highlighted.posted)) && <p>Posted {new Date(postedTime(highlighted.posted)).toLocaleString()}</p>}
          {highlighted.relocation === 'available' && <p>Relocation assistance available</p>}<p className="excerpt">{highlighted.description}{(highlighted.descriptionTruncated ?? highlighted.description?.length === 1400) && '…'}</p>{(highlighted.descriptionTruncated ?? highlighted.description?.length === 1400) && <p className="muted">Excerpt. Read the full description on the source site.</p>}
          <p><strong>Visa sponsorship</strong> · {sponsorshipLabels[highlighted.sponsorship.status]}</p>
          {highlighted.sponsorship.evidence && <blockquote>{highlighted.sponsorship.evidence}</blockquote>}
          <p className="muted">Source {highlighted.source} · Verified {new Date(highlighted.verified).toLocaleDateString()}</p>
          <div className="actions"><button onClick={() => {
            try { sessionStorage.setItem('careerkit:job-title', highlighted.title); } catch {}
            handoff('job-description', highlighted.description, '/resume-tools');
          }}>Compare resume</button>
          <button onClick={() => handoff('tracker-draft', JSON.stringify({ title: highlighted.title, company: highlighted.company, country: highlighted.location, url: highlighted.applyUrl, sponsorship: sponsorshipLabels[highlighted.sponsorship.status] }), '/application-tracker')}>Track application</button>
          <button disabled={expired} onClick={() => download('careerkit-job.json', JSON.stringify({ version:1, jobs:[{ title:highlighted.title, url:highlighted.applyUrl }] }), 'application/json')}>Export job for extension</button></div>
          {!expired && safeHttps(highlighted.applyUrl) && <a className="primary" href={safeHttps(highlighted.applyUrl)} target="_blank" rel="noopener noreferrer">View on {highlighted.source} <ArrowUpRight size={16}/></a>}
        </> : <><Shield size={23}/><h3>Private by design</h3><p>{privacy}</p><a href="/privacy">Read the privacy policy <ArrowUpRight size={15}/></a></>}</aside>
      </div>
      <p className="muted">Listings come from supported public feeds. Coverage varies by country and role. Remotive posts are delayed by 24 hours. Always confirm availability and visa terms at the source.</p>
    </section>
    {applying && <Suspense fallback={<p className="notice" role="status">Opening application…</p>}>
      <Apply key={applying.id} job={applying} versions={versions} base={base ?? selectedResume ?? (versions.length === 1 ? versions[0] : null)} setBase={setBase}
        close={() => setApplying(null)} tracked={alreadyTracked(applying)}/>
    </Suspense>}
  </>;
}

createRoot(document.getElementById('root')!).render(<App/>);
