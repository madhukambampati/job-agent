import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowDown, ArrowUpRight, BriefcaseBusiness, FileText, Globe2, LayoutDashboard, Moon, Search, Shield, Sun, Mic, Calculator, Puzzle, ListChecks } from 'lucide-react';
import { countries, matchesJob, safeHttps, sponsorshipLabels } from './lib/jobs.mjs';
import { activeSponsors } from './lib/sponsors.mjs';
import { scoreResume } from './lib/scoring.mjs';
import { download, readLocal, saveLocal } from './lib/local.mjs';
import './style.css';

const Tools = lazy(() => import('./tools'));
const privacy = 'Your personal career data stays on your device until you choose to share it with an employer.';
const tools = [
  ['/resume-tools', 'Resume Tools', 'Create a resume or compare it with a job description.', FileText],
  ['/interview-preparation', 'Interview Preparation', 'Practice role-specific questions and structure your answers.', Mic],
  ['/salary-tools', 'Salary Tools', 'Convert pay rates and compare offers.', Calculator],
  ['/application-tracker', 'Application Tracker', 'Keep applications and follow-ups together.', LayoutDashboard],
  ['/autofill-extension', 'Autofill Extension', 'Review contact fields before filling a permitted browser form.', Puzzle],
  ['/autopilot', 'Autopilot', 'Organize a local queue and take applications through review.', ListChecks],
] as const;

const path = location.pathname.replace(/\/+$/, '') || '/';
const segment = path.startsWith('/jobs/') ? path.split('/')[2] : 'worldwide';
const isHome = path === '/';
const isJobs = isHome || path === '/jobs' || path.startsWith('/jobs/');
async function getFeedFile(path: string, signal?: AbortSignal) {
  if (!/^[a-f0-9]{24}\/[a-z0-9-]+\.json$/.test(path)) throw new Error('Invalid feed path.');
  const response = await fetch('/feed/' + path, { signal });
  if (!response.ok) throw new Error('Unable to load this feed page.');
  const entries = await response.json();
  if (!Array.isArray(entries)) throw new Error('Invalid feed page.');
  return entries;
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
  const [filter, updateFilter] = useState({ query: '', workplace: segment === 'remote' ? 'remote' : '', sponsorship: '', type: '', level: '', location: '', industry: '', since: '', relocation: false, minSalary: '', currency: '' });
  const [manifest, setManifest] = useState<any>(null);
  const [jobs, setJobs] = useState<any[]>([]);
  const [searchResults, setSearchResults] = useState<{ key: string, jobs: any[] } | null>(null);
  const [searching, setSearching] = useState(false);
  const currentSearch = useRef<AbortController | null>(null);
  const detailRequest = useRef<AbortController | null>(null);
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(true);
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
  const filteredMatch = (job: any) => {
    if (!selectedResume || !minMatch) return true;
    const score = scoreResume(selectedResume.text, (job.skills ?? []).join('\n')).score;
    return score !== null && score >= Number(minMatch);
  };
  function handoff(key: string, value: string, path: string) {
    try { sessionStorage.setItem('careerkit:' + key, value); location.assign(path); }
    catch { setError('This browser blocked the local handoff.'); }
  }
  const key = country !== 'worldwide' ? country : ['remote', 'sponsorship'].includes(segment) ? segment : 'worldwide';
  const files: string[] = manifest?.segments?.[key] ?? [];
  const set = (name: string, value: string | boolean) => updateFilter(previous => ({ ...previous, [name]: value }));
  useEffect(() => {
    const controller = new AbortController();
    fetch('/feed/index.json', { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error();
      setManifest(await response.json());
    }).catch(() => {
      if (!controller.signal.aborted) { setError('The public job feed could not be loaded.'); setBusy(false); }
    });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    currentSearch.current?.abort();
    detailRequest.current?.abort();
    setSearching(false); setSearchResults(null); setJobs([]); setPage(0); setSelection(null); setError('');
    return () => { currentSearch.current?.abort(); detailRequest.current?.abort(); };
  }, [key]);
  useEffect(() => {
    if (!manifest) return;
    const file = files[page];
    if (!file || !/^[a-f0-9]{24}\/[a-z0-9-]+\.json$/.test(file)) { setBusy(false); return; }
    const controller = new AbortController();
    setBusy(true);
    getFeedFile(file, controller.signal).then(incoming => {
      if (!controller.signal.aborted) setJobs(previous => [...new Map([...previous, ...incoming].map(job => [job.id, job])).values()]);
    }).catch(() => {
      if (!controller.signal.aborted) setError('This page of listings could not be loaded.');
    }).finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [manifest, key, page]);
  const priorApplications = readLocal('tracker', []);
  const exclusions = new Set(excluded.split(',').map(value => value.trim().toLowerCase()).filter(Boolean));
  const alreadyTracked = (job: any) => priorApplications.some((record: any) => (record.url && record.url === job.applyUrl)
    || [record.title, record.company].every((value, index) => value?.trim().toLowerCase() === [job.title, job.company][index].trim().toLowerCase()));
  const filtered = (list === 'saved' ? saved : list === 'recent' ? recent : searchResults?.key === key ? searchResults.jobs : jobs)
    .filter(job => !exclusions.has(job.company.toLowerCase()) && filteredMatch(job) && matchesJob(job, filter) && (segment !== 'sponsorship' || ['available', 'conditional'].includes(job.sponsorship.status)));
  const freshness = manifest?.refreshed ? new Date(manifest.refreshed) : null;
  const stale = freshness && Date.now() - freshness.getTime() > 72 * 3600 * 1000;
  const heading = segment === 'sponsorship' ? 'Visa sponsorship jobs' : segment === 'remote' ? 'Remote jobs'
    : countries.has(segment) && segment !== 'worldwide' ? 'Jobs in ' + countries.get(segment) : 'Find jobs';
  async function completeSearch() {
    document.getElementById('results')?.scrollIntoView();
    setList('feed'); setError('');
    const index = manifest?.indexes?.[key];
    if (!index || searchResults?.key === key) return;
    currentSearch.current?.abort();
    const controller = new AbortController();
    currentSearch.current = controller;
    setSearching(true);
    try {
      const rows = await getFeedFile(index, controller.signal);
      if (!controller.signal.aborted) setSearchResults({ key, jobs:rows });
    } catch {
      if (!controller.signal.aborted) setError('The search index could not load. You can still browse the listings already displayed.');
    } finally {
      if (!controller.signal.aborted) setSearching(false);
    }
  }
  async function choose(job: any) {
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
        if (!controller.signal.aborted) setError('This job detail could not be loaded.');
        return;
      }
    }
    setSelection(job);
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
      } catch { setError('Could not load this listing to save a copy.'); return; }
    }
    const next = saved.some(item => item.id === job.id) ? saved.filter(item => item.id !== job.id) : [...saved, job];
    if (saveLocal('saved', next)) setSaved(next);
    else setError('Your browser could not save this job locally.');
  }
  return <>
    <section className={isHome ? 'hero' : 'hero compact'}>
      <div className="wrap">
        {isHome && <span className="eyebrow"><Globe2 size={16}/> WORLDWIDE JOB DISCOVERY</span>}
        <h1>{isHome ? <>Your Career.<br/><em>Zero Cost.</em></> : heading}</h1>
        <p>{isHome ? 'Discover jobs, prepare your resume, and keep track of every application. Free to use, with your career data on your device.' : 'Browse listings from supported public sources. Search and filters run in your browser.'}</p>
        <form className="search" onSubmit={event => { event.preventDefault(); void completeSearch(); }}>
          <label className="query"><Search size={20}/><input aria-label="Job title, skill, or company" placeholder="Job title, skill, or company" value={filter.query} onChange={event => set('query', event.target.value)}/></label>
          <label className="country"><Globe2 size={19}/><select aria-label="Country" value={country} onChange={event => setCountry(event.target.value)}>{[...countries].map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
          <button className="primary">Search jobs <ArrowDown size={16}/></button>
        </form>
        <div className="quick"><button aria-pressed={filter.workplace === 'remote'} onClick={() => set('workplace', filter.workplace === 'remote' ? '' : 'remote')}>Remote</button><a href="/jobs/sponsorship">Visa sponsorship <ArrowUpRight size={15}/></a></div>
      </div>
    </section>
    <section className="wrap results" id="results">
      <div className="results-heading"><div><h2>{isHome ? 'Latest jobs' : 'Job listings'}</h2><p className="muted">{freshness ? 'Last refreshed ' + freshness.toLocaleString() : 'No successful feed refresh recorded.'}{stale ? ' Listings may be stale.' : ''}</p></div>
        <div className="switches">{[['feed', 'Listings'], ['saved', 'Saved'], ['recent', 'Recently viewed']].map(([id, label]) => <button key={id} aria-pressed={list === id} onClick={() => { detailRequest.current?.abort(); setList(id); setSelection(null); }}>{label}</button>)}</div>
      </div>
      <details className="filters"><summary>More filters</summary>{!searchResults && <p className="muted">Filters apply to loaded listings. Select Search jobs to include the full selected feed.</p>}<div className="fields">
        <label>Workplace<select value={filter.workplace} onChange={event => set('workplace', event.target.value)}>{['', 'remote', 'hybrid', 'onsite'].map(item => <option key={item} value={item}>{item || 'Any workplace'}</option>)}</select></label>
        <label>Sponsorship<select value={filter.sponsorship} onChange={event => set('sponsorship', event.target.value)}><option value="">Any status</option>{Object.entries(sponsorshipLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label>Employment type<select value={filter.type} onChange={event => set('type', event.target.value)}>{['', 'full-time', 'part-time', 'contract', 'freelance', 'permanent', 'internship'].map(item => <option key={item} value={item}>{item || 'Any type'}</option>)}</select></label>
        <label>Seniority<select value={filter.level} onChange={event => set('level', event.target.value)}>{['', 'entry', 'experienced', 'senior', 'leadership'].map(item => <option key={item} value={item}>{item || 'Any level'}</option>)}</select></label>
        <label>City, province or state<input value={filter.location} onChange={event => set('location', event.target.value)}/></label>
        <label>Industry<input value={filter.industry} onChange={event => set('industry', event.target.value)}/></label>
        <label>Posted since<input type="date" value={filter.since} onChange={event => set('since', event.target.value)}/></label>
        <label className="check"><input type="checkbox" checked={filter.relocation} onChange={event => set('relocation', event.target.checked)}/> Relocation assistance</label>
        <label>Exclude companies (comma separated)<input value={excluded} onChange={event => setExcluded(event.target.value)} /></label>
        {!!versions.length && <><label>Resume version for local filtering<select value={version} onChange={event => setVersion(event.target.value)}><option value="">No resume selected</option>{versions.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label>Minimum estimated match (%)<input disabled={!selectedResume} type="number" min="0" max="100" value={minMatch} onChange={event => setMinMatch(event.target.value)}/></label></>}
      </div></details>
      {error && <p role="alert">{error}</p>}
      {list === 'feed' && !!filtered.length && <details className="filters"><summary>Export a local review queue</summary>
        <p>Use the filters above to choose opportunities. Only loaded listings are considered. Jobs already in your tracker are excluded. Remotive links open the source listings for manual review.</p>
        <div className="actions"><label>Maximum jobs<input type="number" min="1" max="10" value={queueLimit || ''} onChange={event => setQueueLimit(Number(event.target.value))}/></label>
        <button disabled={!Number.isInteger(queueLimit) || queueLimit < 1 || queueLimit > 10 || !filtered.some(job => safeHttps(job.applyUrl) && !alreadyTracked(job))}
          onClick={() => {
            const jobs = filtered.filter(job => safeHttps(job.applyUrl) && !alreadyTracked(job)).slice(0, queueLimit).map(job => ({ title:job.title, url:job.applyUrl }));
            download('careerkit-review-queue.json', JSON.stringify({ version:1, jobs }), 'application/json');
          }}>Export selected search results</button></div>
      </details>}
      <div className="job-layout">
        <div className="job-list">
          {filtered.map(job => <article className="job" key={job.id}>
            <div className="company-icon" aria-hidden="true">{job.company.slice(0, 2).toUpperCase()}</div><div><h3><button className="job-title" onClick={() => choose(job)}>{job.title}</button></h3><p>{job.company} · {job.location || 'Location unspecified'}</p>
            <div className="tags"><span>{job.workplace}</span>{['available', 'conditional'].includes(job.sponsorship.status) && <span>Visa sponsorship · {sponsorshipLabels[job.sponsorship.status]}</span>}<span>{job.source}</span></div></div>
            <button className="save" aria-pressed={saved.some(item => item.id === job.id)} onClick={() => void toggleSave(job)}>{saved.some(item => item.id === job.id) ? 'Saved' : 'Save'}</button>
          </article>)}
          {(busy || searching) && list === 'feed' && <p role="status">Loading listings…</p>}
          {!filtered.length && !busy && !searching && <div className="empty"><BriefcaseBusiness/><h3>{list === 'feed' ? 'No jobs in these results' : list === 'saved' ? 'No saved jobs' : 'No recently viewed jobs'}</h3><p>{list === 'feed' ? searchResults?.key === key ? 'Try a different country or fewer filters.' : 'Choose Search jobs to search the full selected feed, or change your filters.' : 'Jobs you select will appear here.'}</p></div>}
          {list === 'feed' && !busy && searchResults?.key !== key && page + 1 < files.length && <button className="load" onClick={() => setPage(page + 1)}>Load more listings</button>}
        </div>
        <aside className="detail">{selection ? <>
          <h3>{selection.title}</h3><p>{selection.company} · {selection.location}</p>
          <p>{selection.remoteEligibility === 'worldwide' ? 'Worldwide remote' : selection.remoteEligibility === 'restricted' ? 'Remote with geographic restrictions' : 'Check location eligibility with the employer'}</p>
          <p>{[selection.type, selection.level, selection.salaryText].filter(Boolean).join(' · ')}</p>
          {!!selection.skills?.length && <p>Skills mentioned · {selection.skills.join(', ')}</p>}
          {selection.posted && <p>Posted {new Date(selection.posted).toLocaleDateString()}</p>}
          {selection.relocation === 'available' && <p>Relocation assistance available</p>}<p className="excerpt">{selection.description}{(selection.descriptionTruncated ?? selection.description?.length === 1400) && '…'}</p>{(selection.descriptionTruncated ?? selection.description?.length === 1400) && <p className="muted">Excerpt. Read the full description on the source site.</p>}
          <p><strong>Visa sponsorship</strong> · {sponsorshipLabels[selection.sponsorship.status]}</p>
          {selection.sponsorship.evidence && <blockquote>{selection.sponsorship.evidence}</blockquote>}
          <p className="muted">Source {selection.source} · Verified {new Date(selection.verified).toLocaleDateString()}</p>
          <div className="actions"><button onClick={() => {
            try { sessionStorage.setItem('careerkit:job-title', selection.title); } catch {}
            handoff('job-description', selection.description, '/resume-tools');
          }}>Compare resume</button>
          <button onClick={() => handoff('tracker-draft', JSON.stringify({ title: selection.title, company: selection.company, country: selection.location, url: selection.applyUrl, sponsorship: sponsorshipLabels[selection.sponsorship.status] }), '/application-tracker')}>Track application</button>
          <button onClick={() => download('careerkit-job.json', JSON.stringify({ version:1, jobs:[{ title:selection.title, url:selection.applyUrl }] }), 'application/json')}>Export job for extension</button></div>
          {safeHttps(selection.applyUrl) && <a className="primary" href={safeHttps(selection.applyUrl)} target="_blank" rel="noopener noreferrer">View on {selection.source} <ArrowUpRight size={16}/></a>}
        </> : <><Shield size={23}/><h3>Private by design</h3><p>{privacy}</p><a href="/privacy">Read the privacy policy <ArrowUpRight size={15}/></a></>}</aside>
      </div>
    </section>
  </>;
}

createRoot(document.getElementById('root')!).render(<App/>);
