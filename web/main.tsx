import {Brand} from "./brand";
import WorkspaceRoute from './route-loading';
import ResumeStart, {preferredResume} from './resume-start';
import {reviewDestination} from './lib/partner-route.mjs';
import {resolveAtsUrl} from '../scripts/ats-url.mjs';
import { locationSummary, portalName } from './lib/listing-display.mjs';
import {creditsFor,jobCredits} from './lib/job-credits.mjs';
import {readJobPreferences, saveJobPreferences} from './lib/job-preferences.mjs';
import {canadaEligibility, following, paySignal, publishedPay} from './lib/decision.mjs';
import {boardFit,companies} from './lib/one-tap-boards.mjs';
import Hero from './hero';
import {currentOpenings,enrichOpening,hideBoardCopies,isFollowedOpening,mergeOpenings,refreshBookmark} from './lib/followed-openings.mjs';
import {useFollowedOpenings} from './use-followed-openings';
import {FirstSteps} from './first-steps';
import {employerBrowseFilter,discoveryDefaults,rankListings,similarOpenings,hasDescription,postingAge} from './lib/discovery.mjs';
import {withinPublicationWindow} from './lib/publication-window.mjs';
import DiscoveryFields,{SupportCoverage,SupportDetails} from './discovery-fields';
import {suggestQuery} from './lib/suggest.mjs';
import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Flag, FileText, Layers, Zap, ArrowUpDown, Coins, ArrowLeft, ArrowRight, Bookmark, Check, Clock3, Columns3, MapPin, ChevronDown, RefreshCw, SlidersHorizontal, ArrowUpRight, BriefcaseBusiness, Globe2, LockKeyhole, Moon, Plus, Search, Send, Sun, X } from 'lucide-react';
import { countries, matchesListing as matchesJob, searchRelevance, testingQuery, safeHttps, sponsorshipLabels, isExpired, postedTime, roleOptions, relatedTestingQuery } from './lib/jobs.mjs';
import { localDateKey } from './lib/calendar.mjs';
import { jobLanding } from './lib/landing.mjs';
import SourceHealth from './source-health';
import {latestSourceAttempt} from './lib/source-health.mjs';
import { employmentLabel, employmentType, employmentOptions } from './lib/employment.mjs';
import { isTracked, trackJob } from './lib/track-job.mjs';
import { indexMatcher, listingMatcher, reviewMatch } from './lib/scoring.mjs';
import { titleHint } from './lib/title-hint.mjs';
import { clearCareerKit, download, pruneReceiptChecks, readLocal, saveLocal } from './lib/local.mjs';
import {leverDirectory} from './lib/lever-route.mjs';
import {findPublication} from './lib/lever-publication';
import { feedSignal, validFeed, getFeedFile, getRegion, employerFiles, type Feed, type Region } from './lib/public-feed';
import './style.css';
import './discovery.css';
import './jobs.css';
import {Workspace,tools} from './workspace';
import {JobTools,PreferenceCheck,Comparison,SearchPresets,useConnection,Connection,getHidden} from './job-actions';
import {readSession} from './lib/auto-session';
import {checkReminders} from './lib/reminders.mjs';
import {strongThreshold} from './lib/insights.mjs';

const Queue = lazy(() => import('./auto-apply'));
const Apply = lazy(() => import('./apply'));
const dateOptions = [['','Any time'],['1','Last 24 hours'],['3','Last 3 days'],['7','Last 7 days'],['30','Last 30 days'],['custom','Custom date']];
function postedLabel(timestamp:number, now:number) {
  const hours = Math.floor((now - timestamp) / 3_600_000);
  if (!Number.isFinite(hours) || hours < 0) return '';
  if (!hours) return 'Under 1h ago';
  return hours < 24 ? hours + 'h ago' : Math.floor(hours / 24) + 'd ago';
}
const listingUrl = job => safeHttps(isFollowedOpening(job) ? job.readUrl : job.applyUrl);
function SourceLink({ job }) {
  const portal = isFollowedOpening(job) ? portalName(job.applyUrl) : employerPath(job)?.portal;
  return listingUrl(job) ? <a className={portal ? 'direct-link' : undefined} href={listingUrl(job)} rel="noopener noreferrer" target="_blank">{portal ? 'Direct · '+portal : job.source} <ArrowUpRight size={13}/></a> : job.source;
}

function JobCredits({jobs}) {
  const credits = creditsFor(jobs);
  if (!credits.length) return null;
  return <div className="job-credits muted">Filtered and normalized from {credits.map(([source,name,url,license,licenseName],i)=>
    <React.Fragment key={source}>{i>0 && ' · '}<a href={url} target="_blank" rel="noopener noreferrer">{name}</a>
      {license && <> (<a href={license} target="_blank" rel="noopener noreferrer">{licenseName}</a>)</>}</React.Fragment>)}</div>;
}

import {JobAction} from './one-tap-button';
import {employerOpenings,employerPath} from './lib/employer-path.mjs';
import {jobRoute} from './lib/job-route.mjs';
import {oneTapEligible,oneTapKey,watchDevice} from './lib/one-tap.mjs';
// Keep the Apply entry available whenever the navigation itself can load.
// The editor, queue and file processors load independently inside the page.
import ApplyPage from './apply-page';
const Tracker = lazy(() => import('./tracker'));
const Support = lazy(() => import('./support'));
const supportLinks = [['/help','Help'],['/faq','FAQ'],['/terms','Terms'],['/privacy','Privacy'],['/contact','Contact']];
const path = location.pathname.replace(/\/+$/, '') || '/';
const segment = path.startsWith('/jobs/') ? path.split('/')[2] : 'worldwide';
const landing = jobLanding(path);
const initialCountry = landing?.country ?? (countries.has(segment) ? segment : 'worldwide');
const section = supportLinks.some(([href]) => path === href) ? 'Support'
  : path === '/apply' ? 'Apply' : path === '/application-tracker' ? 'Tracker' : 'Jobs';
const Practice=lazy(()=>import('./interview'));
const Dashboard=lazy(()=>import('./dashboard'));
const Settings=lazy(()=>import('./dashboard').then(m=>({default:m.Settings})));
const Studio=lazy(()=>import('./studio'));
const Profile=lazy(()=>import('./profile'));
const Pilot=lazy(()=>import('./autopilot-page'));
const OneTap=lazy(()=>import('./one-tap-page'));
const matchesEntry=path==='/jobs/matches';
const workspacePages={
  '/interview-preparation':<Practice/>, '/dashboard':<Dashboard/>, '/settings':<Settings/>, '/profile':<Profile/>, '/autopilot':<Pilot/>, '/one-tap':<OneTap/>,
  '/cover-letters':<Studio letters/>, '/resume-studio':<Studio letters={false}/>,
};
const privatePage=workspacePages[path];

function Privacy() {
  const modal = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (location.hash === '#privacy') modal.current?.showModal();
  }, []);
  function clear() {
    if (!confirm('Delete all AspirantsForYou data in this browser, including saved resumes, jobs, applications, inbox messages, reviewed documents and answers?')) return;
    try {
      clearCareerKit();
      localStorage.setItem('careerkit:reset',crypto.randomUUID());
      localStorage.removeItem('careerkit:reset');
      location.reload();
    }
    catch { setError('This browser blocked deletion. Clear site data in your browser settings.'); }
  }
  return <footer><div className="wrap footer">
    <span><LockKeyhole size={14}/> {oneTapKey()?'Review each job before authorizing a private cloud submission.':'Your data stays in this browser until you share it.'}</span>
    <nav aria-label="Footer">{supportLinks.map(([href,label]) =>
      <a key={href} href={href+'/'} aria-current={path === href ? 'page' : undefined}>{label}</a>)}</nav>
    <button onClick={() => modal.current?.showModal()}>Privacy &amp; data</button>
    <dialog className="privacy-panel" aria-labelledby="privacy-heading" ref={modal}>
      <div className="sheet-head"><h2 id="privacy-heading">Privacy &amp; data</h2>
        <button aria-label="Close privacy" className="icon" onClick={() => modal.current?.close()}><X size={18}/></button></div>
      <p>Searches, resume matching and document preparation run on this device. Optional AI ranks work examples only when you request it and Chrome has a local model available. Your saved jobs, recent views, saved resumes, answers, imported inbox messages, queue preferences and tracked application packs stay in this browser. People using the same browser profile can access them.</p>
      <p>The host receives ordinary connection details and requests for public pages and job files. Search text stays on this device.{oneTapKey() && <> On paired devices, Jobs checks followed company boards through your private service. Dated Tracker entries can sync for duplicate checks. Apply sends your selected file, approved answers and job through that service.</>} There are no analytics or advertising scripts.</p>
      {import.meta.env.VITE_CAREERKIT_OUTLOOK_CLIENT_ID&&<p>Outlook reads require your permission. Clearing this browser’s data does not revoke access in your Microsoft account. Manage application permissions there separately.</p>}
      <p>Job sites have their own privacy policies. You choose what to share with the desktop extension or an employer. Clearing site data leaves downloads, extension data, private cloud records and other browser profiles untouched.</p>
      <div className="actions">
        <button onClick={() => download('aspirantsforyou-local-data.json', JSON.stringify(Object.fromEntries(
          ['profiles','profile','searchPresets','skipped','jobPreferences','focusCountry','strongThreshold','reminders','resumes','defaultResumeId','saved','recent','tracker','inbox','autopilot'].map(key => [key,readLocal(key,key === 'profile' ? {} : key==='defaultResumeId'?'':[])]))),'application/json')}>Download my data</button>
        <button className="delete-local" onClick={clear}>Clear all site data</button>
      </div>
      {error && <p role="alert">{error}</p>}
    </dialog>
  </div></footer>;
}


function PostingAge({job,now}) {
  const old=['old','older'].includes(postingAge(job,now));
  const age=postedLabel(postedTime(job.posted),now) || job.postedDay || 'Date unconfirmed';
  return <span className={old?'old-posting':undefined}>{old && 'Older than 30 days · '}{age}</span>;
}

function JobMeta({job,filter}) {
  const type = employmentType(job);
  const location = locationSummary(job);
  const hourlySchedule = job.salary?.interval==='hour' && ['full-time','part-time'].includes(type);
  return <div className="job-meta">
    {location && <span className={location!==job.location?'multi-place':undefined} title={job.location}><MapPin size={14}/>{location}</span>}
    {['hybrid','onsite','remote'].includes(job.workplace) && <span><Globe2 size={14}/>{job.workplace==='hybrid'?'Hybrid':job.workplace==='onsite'?'Onsite':job.remoteEligibility === 'worldwide' ? 'Worldwide remote' : 'Remote'}</span>}
    {canadaEligibility(job) && <span>{canadaEligibility(job)}</span>}
    {['entry','experienced','senior','leadership'].includes(job.level) && <span>{job.level==='entry'?'Entry level':employmentLabel(job.level)}</span>}
    {Number.isFinite(job.discovery?.experience) && <span>{job.discovery.experience}+ years</span>}
    {!!filter.includeUnknown && (filter.type && !type || filter.workplace && !job.workplace) &&
      <span className="unknown-terms">Unconfirmed · {[filter.type && !type && 'employment type',filter.workplace && !job.workplace && 'workplace'].filter(Boolean).join(', ')}</span>}
    {paySignal(job,filter) && <span>{paySignal(job,filter)}</span>}
    {type && <span><BriefcaseBusiness size={14}/>{employmentLabel(type)}{hourlySchedule && ' schedule'}</span>}
  </div>;
}

function Evidence({rows,excerpt=false,featured=false}) {
  const found=rows.filter(row=>row.evidence);
  const missing=rows.filter(row=>!row.evidence);
  return <>
    {found.length ? <span className="found-skills"><Check size={16}/> {featured?'Found · ':''}{found.slice(0,3).map(row=>row.skill).join(', ')}</span>
      : <span>No supporting evidence found</span>}
    {!!missing.length && <span className="to-review"><Flag size={15}/> No evidence · {missing.slice(0,2).map(row=>row.skill).join(', ')}</span>}
    <details className="match-why">
      <summary>Why this match?</summary>
      <p>This estimate compares your resume with the available requirements. It is not an employer ATS score.</p>
      {excerpt && <p>Only an excerpt was available.</p>}
      {found.map((row,i)=><p key={i}><b>{row.skill}</b> · “{row.evidence}”</p>)}
      {!!missing.length && <p>No resume evidence for {missing.map(row=>row.skill).join(', ')}. Check these requirements before applying.</p>}
    </details>
  </>;
}

function MatchHighlights({job,score,evidence,hasResume,open,followed,now,filter,country}) {
  const confirmedCountry=country!=='worldwide' && job.countries?.includes(country) &&
    (job.workplace!=='remote' || job.remoteEligibility==='restricted');
  return <div className="flight-evidence">
    {score!=null ? <Evidence rows={evidence} excerpt={job.descriptionTruncated} featured/> : <>
      {followed && <span><Check size={16}/>Followed company</span>}
      {postingAge(job,now)==='fresh' && <span><Check size={16}/>Posted within 30 days</span>}
      {confirmedCountry && !(country==='canada' && canadaEligibility(job)) && <span><Check size={16}/>{countries.get(country)} listed</span>}
      {filter.workplace && job.workplace && <span><Check size={16}/>Work mode matches</span>}
      {job.metadataOnly ? <span>Full description unavailable here.</span>
        : !hasResume ? <span>Compare your resume privately on this device.</span>
        : <span>No comparable requirements in this listing.</span>}
    </>}
    <button type="button" className="inspect-role" onClick={open}>View role <ArrowUpRight size={15}/></button>
  </div>;
}

function FeedTime({ value, full = false }:{value:string, full?:boolean}) {
  const date = new Date(postedTime(value));
  if (!Number.isFinite(date.getTime())) return <>Unknown</>;
  return <time dateTime={date.toISOString()} title={date.toLocaleString()}>
    {date.toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',
      ...(full ? {year:'numeric',timeZoneName:'short'} as const : {})})}
  </time>;
}

function App() {
  const [list,setList]=useState(location.hash==='#saved'?'saved':'feed');
  const [navigation,navigate]=useState(0);
  function showJobs(saved:boolean) {
    setList(saved?'saved':'feed');
    navigate(n=>n+1);
  }
  useEffect(()=>{
    const timer=setInterval(checkReminders,60000);
    document.addEventListener('visibilitychange',checkReminders);checkReminders();
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',checkReminders);};
  },[]);
  useEffect(()=>{
    const prune=()=>pruneReceiptChecks();
    prune();
    const cleanup=window.setInterval(prune,60_000);
    const reset=(event:StorageEvent)=>{
      if (!event.key || event.key==='careerkit:tracker') prune();
      if ((event.key==='careerkit:reset' && event.newValue) || event.key==='careerkit:profiles') {
        try { for (const key of Object.keys(sessionStorage)) if(key.startsWith('careerkit:')) sessionStorage.removeItem(key); }
        finally { location.reload(); }
      }
    };
    const restore=(event:PageTransitionEvent)=>{
      prune();
      // Jobs revalidates its feed and resets private drafts separately so
      // browser Back can preserve the applicant's active search filters.
      if(!event.persisted || section==='Jobs' && !privatePage) return;
      try { sessionStorage.removeItem('careerkit:apply-filters'); } finally {location.reload();}
    };
    window.addEventListener('storage',reset);
    window.addEventListener('pageshow',restore);
    return ()=>{window.clearInterval(cleanup);window.removeEventListener('storage',reset);window.removeEventListener('pageshow',restore);};
  },[]);
  // A device preference is a fallback, never a saved user choice.
  const [preference,setPreference]=useState<string|null>(()=>readLocal('theme',null));
  const [system]=useState(()=>window.matchMedia?.('(prefers-color-scheme: dark)'));
  const [dark,setDark]=useState(()=>!!system?.matches);
  useEffect(()=>{
    if (preference || !system) return;
    const update=()=>setDark(system.matches);
    system.addEventListener?.('change',update);
    update();
    return ()=>system.removeEventListener?.('change',update);
  },[preference,system]);
  const theme=preference ?? (dark?'dark':'light');
  React.useLayoutEffect(()=>{document.documentElement.dataset.theme=theme;},[theme]);
  function setTheme(value:string) {
    setPreference(value);
    saveLocal('theme',value);
  }
  return <>
    <a className="skip" href="#main" onClick={() => document.getElementById('main')?.focus()}>Skip to content</a>
    <Workspace saved={list==='saved'} showJobs={!privatePage && section==='Jobs'?showJobs:undefined} path={path} theme={theme} setTheme={setTheme}/>
    <main id="main" tabIndex={-1}>
      <WorkspaceRoute name={privatePage||matchesEntry ? tools.find(([id])=>id===path)?.[1] ?? section : section}>
        {privatePage ?? (section === 'Jobs' ? <Jobs list={list} setList={setList} navigation={navigation}/> : section === 'Apply' ? <ApplyPage/> : section === 'Tracker' ? <Tracker/> : <Support path={path}/>)}
      </WorkspaceRoute>
    </main>
    <Privacy/>
  </>;
}

// These are fixed public destinations. Never put a visitor's search or
// filters into a link, fetch these pages, or count them as feed results.
const manulifeBoard='https://manulife.wd3.myworkdayjobs.com/MFCJH_Jobs';
const employerBoards = [
  ['Manulife',manulifeBoard],
  ['Hootsuite','https://job-boards.greenhouse.io/hootsuite'],
  ['Cohere','https://jobs.ashbyhq.com/cohere'],
  ['Waabi','https://jobs.lever.co/waabi'],
];
function EmployerBoards() {
  return <details className="employer-sites">
    <summary aria-label="More employers">More<span>employers</span> <ChevronDown size={16}/></summary>
    <div className="panel">
      <p>AspirantsForYou includes selected openings. Search each employer’s careers page for more roles.</p>
      <div className="directory">{employerBoards.map(([company,href])=>
        <a key={href} href={href} target="_blank" rel="noopener noreferrer">
          <strong>{portalName(href)}</strong><ArrowUpRight size={15}/><span>{company}</span>
        </a>)}</div>
      <p>Found a job? Copy its public link and description into Apply to prepare your documents and return to that posting.</p>
      <a className="add-outside" href="/apply/#single">Add a job from another site <ArrowRight size={15}/></a>
    </div>
  </details>;
}

const canadianCareers = [
  ['Vena Solutions','https://www.lifeatvena.com/'],
  ['CGI Canada','https://www.cgi.com/canada/en-ca/careers'],
  ['Scotiabank Technology','https://jobs.scotiabank.com/go/IT-&-Digital-Banking-Jobs/2298017/'],
  ['Nexxa.AI','https://jobs.ashbyhq.com/nexxa'],
  ['Episode Six','https://episodesix.com/company/careers'],
];
function CanadianSources({sdet}:{sdet:boolean}) {
  return <div className="outside-search">
    {sdet && <a className="primary" href="https://ca.linkedin.com/jobs/sdet-jobs" target="_blank" rel="noopener noreferrer">
      SDET jobs on LinkedIn Canada <ArrowUpRight size={16}/>
    </a>}
    {sdet && <details>
      <summary>Check employer career pages</summary>
      <p>Check each site for current openings and eligible locations.</p>
      {canadianCareers.map(([company,href]) =>
        <a key={company} href={href} target="_blank" rel="noopener noreferrer">{company} <ArrowUpRight size={15}/></a>)}
    </details>}
    <a href="https://www.canada.ca/en/services/jobs.html" target="_blank" rel="noopener noreferrer">Find more jobs on Canada.ca <ArrowUpRight size={15}/></a>
    {sdet && <a href="/apply/#single">Prepare a job you found elsewhere <ArrowRight size={15}/></a>}
  </div>;
}

function Jobs({list,setList,navigation}:{list:string,setList:(key:string)=>void,navigation:number}) {
  // Limit initial rendering and each subsequent batch on small screens.
  const [compact,setCompact]=useState(()=>matchMedia('(max-width: 820px)').matches);
  const paired=!!React.useSyncExternalStore(watchDevice,oneTapKey);
  const batch=compact?10:40;
  useEffect(()=>{
    const media=matchMedia('(max-width: 820px)');
    const sync=()=>{
      setCompact(media.matches);
      // Never discard already rendered rows when a device rotates.
      if (!media.matches) setCount(previous=>Math.max(previous,40));
    };
    media.addEventListener('change',sync);
    return ()=>media.removeEventListener('change',sync);
  },[]);
  const [personal,setPersonal]=useState(matchesEntry);
  const countrySelected=useRef(false);
  const home=path==='/' || path==='/jobs';
  const [initialPreferences]=useState(()=>readJobPreferences());
  const [remembered,setRemembered]=useState(!!initialPreferences);
  const preferredCountry=initialPreferences?.country ?? 'canada';
  // Deep links, saved jobs and dedicated landing pages take priority over defaults.
  const sameRegion=!landing && initialCountry!=='worldwide' && initialCountry===initialPreferences?.country;
  const usePreferences=(home || matchesEntry || sameRegion) && location.hash!=='#direct' && location.hash!=='#saved';
  const [country, setCountry] = useState(usePreferences && initialPreferences ? preferredCountry :
    usePreferences && (home || matchesEntry) ? preferredCountry : initialCountry);
  const boards=useFollowedOpenings();
  const isFollowed=React.useMemo(()=>following(companies()),[boards.rows]);
  const [starter,setStarter]=useState(usePreferences && home && !initialPreferences);
  const defaults = { ...discoveryDefaults, role:'', days:'', query: '', workplace: segment === 'remote' ? 'remote' : '', sponsorship: '', type: '', level: '', location: '', industry: '', since: '', relocation: false, minSalary: '', currency: '', tap: '' };
  // Keep landing filters distinct from blank defaults. They trigger the
  // regional index like manual filters and Reset can remove them.
  const [defaultSite,setDefaultSite]=useState(location.hash!=='#direct');
  const [chosenFilter, updateFilter] = useState(() => ({
    ...defaults,
    ...(usePreferences && initialPreferences && {
      role:initialPreferences.role,query:initialPreferences.query,workplace:initialPreferences.workplace,
      type:initialPreferences.type,currency:initialPreferences.currency,minSalary:initialPreferences.minSalary,payPeriod:initialPreferences.payPeriod,
    }),
    ...(landing && {role:landing.role, query:landing.query, location:landing.location}),
    ...(location.hash==='#direct' && {destination:'direct'}),
  }));
  // The optional shortcut contains no private search terms or personal filters.
  useEffect(()=>{
    if (location.hash==='#direct' && chosenFilter.destination!=='direct') {
      history.replaceState(history.state,'',location.pathname);
    }
  },[chosenFilter.destination]);
  const [now,setNow] = useState(Date.now);
  const [count,setCount] = useState(batch);
  const [applying,setApplying] = useState<any>(null);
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

  const key = country !== 'worldwide' ? country : ['remote', 'sponsorship'].includes(segment) ? segment : 'worldwide';
  const manifest = snapshot?.feed;
  // Keep the initial employer view out of Saved, history, Matches and
  // specialty landings. A deliberate site choice travels with the search.
  const preferEmployers = defaultSite && !chosenFilter.role && !chosenFilter.query.trim() && !starter && !(home && remembered) && list==='feed' && !personal && !landing &&
    segment!=='remote' && segment!=='sponsorship';
  const directFiles=employerFiles(manifest,key);
  const employerDefault = preferEmployers && directFiles.length>0;
  const [confirmedOnly,setConfirmedOnly]=useState(false);
  const selectedFilter = employerDefault ? {...chosenFilter,destination:'direct'} : chosenFilter;
  const filter = list==='feed' ? employerBrowseFilter(selectedFilter,confirmedOnly) : selectedFilter;
  const status=useConnection();
  const [hidden,setHidden]=useState(getHidden);
  const [comparisons,setComparisons]=useState<any[]>([]);
  const [notice,setNotice]=useState('');
  const [queue,setQueue]=useState(readSession);
  useEffect(()=>{
    const sync=()=>{setQueue(readSession());setHidden(getHidden());};
    window.addEventListener('storage',sync); window.addEventListener('careerkit:queue',sync);
    return ()=>{window.removeEventListener('storage',sync);window.removeEventListener('careerkit:queue',sync);};
  },[]);
  const queued=new Set([...(queue?.waiting??[]),...(queue?.picks??[]).map(row=>row.id)]);
  function skip(id:string) {
    const next=id?[id,...hidden.filter(key=>key!==id)].slice(0,500):[];
    if(!saveLocal('skipped',next)) {setNotice('Could not save this preference. Check browser storage.');return;}
    setHidden(next); setSelection(null); setNotice(id?'Skipped in search. Restore skipped jobs above.':'Skipped listings restored.');
  }
  function compare(job:any) {
    if(comparisons.some(item=>item.id===job.id)) setComparisons(comparisons.filter(item=>item.id!==job.id));
    else if(comparisons.length>=2) setNotice('Clear the current comparison before adding another job.');
    else {setComparisons([...comparisons,job]);setNotice('');
      if(comparisons.length)requestAnimationFrame(()=>document.querySelector('.ck-comparison')?.scrollIntoView({block:'center'}));}
  }
  const [explore,setExplore] = useState<boolean|null>(null);
  const [versions,setVersions] = useState<any[]>(() => readLocal('resumes', []));
  const [base,setBase] = useState(()=>preferredResume(versions));
  const [inlineQueue,setInlineQueue]=useState<Record<string,unknown>|null>(null);
  const queueTrigger=useRef<HTMLButtonElement>(null);
  const queueHeading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{if(inlineQueue) queueHeading.current?.focus();},[inlineQueue]);
  const [version, setVersion] = useState(base?.id || '');
  const [excluded, setExcluded] = useState('');
  const selectedResume = base || versions.find(item => item.id === version);
  const [minimum,setMinMatch] = useState<string|null>(null);
  const matching = personal && list==='feed';
  const minMatch = minimum ?? (matching && selectedResume ? String(strongThreshold(readLocal('strongThreshold',80))) : '');
  const indexScore = React.useMemo(() => selectedResume ? indexMatcher(selectedResume.text) : null, [selectedResume]);
  const [showFilters, setShowFilters] = useState(false);
  useEffect(()=>{
    if(!navigation)return;
    setInlineQueue(null);
    if(list==='feed') switchView(false);
    else {
      detailRequest.current?.abort();setOpening('');setSelection(null);setCount(batch);
    }
    window.scrollTo(0,0);
  },[navigation]);
  useEffect(()=>{if(list!=='saved' && location.hash==='#saved')history.replaceState(null,'',location.pathname);},[list]);
  const [sort,setSort]=useState('');
  const [includeLinks,setIncludeLinks]=useState<boolean|null>(null);
  const estimate = React.useMemo(()=>selectedResume?.text ? listingMatcher(selectedResume.text) : null,[selectedResume?.text]);
  const closeness = React.useMemo(()=>titleHint(selectedResume?.text ?? ''),[selectedResume?.text]);
  const canSortPay=/^[A-Z]{3}$/.test(filter.currency);
  // Browse by freshness even with a saved default. A deliberate, temporary
  // resume comparison and the Matches tab prioritize evidence instead.
  const comparing=estimate && (matching || (!paired && !selectedResume?.id));
  const order = sort && !(sort==='match' && !estimate || sort==='salary' && !canSortPay)
    ? sort : comparing ? 'match' : 'recommended';
  const orderByMatch = order==='match' && list==='feed';
  const filteredMatch = (job: any) => {
    if (!estimate || !minMatch) return true;
    const score = matchFor(job);
    return score !== null && score >= Number(minMatch);
  };
  // Keep temporary resumes and search constraints in memory when switching
  // between Jobs and Matches. Browser history contains only public paths.
  function switchView(matches:boolean, push=true) {
    if (matches!==personal && push) {
      const route=matches ? '/jobs/matches/' : matchesEntry ? '/jobs/' : path==='/' ? '/' : path+'/';
      history.pushState(null,'',route);
    }
    if (matches!==personal) {
      setSort(''); setMinMatch(null);
      // A deliberate country choice and country-specific pages take
      // precedence over the general region preference in Settings.
      if(matches && initialPreferences && !countrySelected.current && (path==='/' || path==='/jobs') && countries.has(preferredCountry))
        setCountry(preferredCountry);
    }
    detailRequest.current?.abort(); setOpening(''); setSelection(null);
    setList('feed'); setPersonal(matches); setExplore(null); setCount(batch);
  }
  useEffect(()=>{
    const restore=()=>switchView(location.pathname.replace(/\/+$/,'')==='/jobs/matches',false);
    window.addEventListener('popstate',restore);
    return ()=>window.removeEventListener('popstate',restore);
  },[personal,batch]);
  const region = snapshot?.key === key ? snapshot : null;
  const jobs = region?.jobs ?? [];
  const page = region?.page ?? 0;
  const files = region?.employerPage ? directFiles : manifest?.segments[key] ?? [];
  const searchResults = region?.index;
  const busy = loading || more || (!region && !feedError);
  function remember(region:string,values:Record<string,unknown>) {
    if(!saveJobPreferences(region,values)){
      setNotice('Could not remember these preferences. Check the pay range or browser storage.');
    } else setRemembered(true);
  }
  function selectCountry(value:string){
    countrySelected.current=true;
    setCountry(value);setStarter(false);
    remember(value,{});
  }
  function set(name:string, value:string|boolean) {
    detailRequest.current?.abort(); setOpening(''); setSelection(null);
    setError(''); setExplore(null);
    if (name==='includeUnknown') setConfirmedOnly(!value);
    if (name==='destination') {
      setConfirmedOnly(false);
      setDefaultSite(false);
      setIncludeLinks(!value && !!directFiles.length);
    }
    const next={...chosenFilter,[name]:value,
      ...(name==='currency'?{minSalary:'',maxSalary:'' as const}:{}),
      ...(name==='since'?{days:''}:name==='days'?{since:''}:{})};
    updateFilter(next);
    if (['role','workplace','type','currency','minSalary','payPeriod'].includes(name)){
      setStarter(false);
      if (name!=='currency'||!value||/^[A-Z]{3}$/.test(String(value))) {
        remember(country,{[name]:value,...(name==='currency'?{minSalary:''}:{})});
      }
    }
    setCount(batch);
  }
  function reset(keepSearch=false,clearRemembered=false) {
    setConfirmedOnly(false);
    if(clearRemembered) remember(keepSearch?country:initialCountry,defaults);
    detailRequest.current?.abort(); setOpening(''); setSelection(null);
    if (!keepSearch) { setCountry(initialCountry); countrySelected.current=true; }
    setStarter(false);
    setDefaultSite(true); setIncludeLinks(null); setSort('');
    setExplore(null); setError(''); setConfirmedOnly(false); updateFilter(keepSearch ? {...defaults,query:filter.query} : defaults);
    setExcluded(''); setMinMatch(''); setCount(batch);
  }
  const check = React.useCallback(async (manual = false) => {
    if (checkRequest.current) return;
    const controller = new AbortController();
    checkRequest.current = controller;
    setNow(Date.now()); setChecking(true); setFeedStatus(''); setFeedError('');
    try {
      const response = await fetch('/feed/index.json', { cache:'no-store',credentials:'omit',redirect:'error', signal:feedSignal(controller.signal) });
      if (!response.ok) throw new Error();
      const next:Feed = await response.json();
      if (controller.signal.aborted) return;
      if (!validFeed(next)) throw new Error();
      // Only fall back on first use if there is no Canadian collection at all.
      if (!manifest && (starter || matchesEntry && !initialPreferences) && !countrySelected.current && !next.segments.canada?.length) setCountry('worldwide');
      if (!manifest || postedTime(next.refreshed) > postedTime(manifest.refreshed) ||
          next.refreshed===manifest.refreshed && latestSourceAttempt(next)>latestSourceAttempt(manifest)) {
        setPending(current => current && postedTime(current.refreshed) > postedTime(next.refreshed) ? current : next);
      } else if (!region) setPending(manifest);
      else if (manual) setFeedStatus('No newer feed available.');
    } catch {
      if (!controller.signal.aborted) setFeedError(region ? 'Could not check for updates. Showing the previous feed.' : 'The public job feed could not be loaded.');
    } finally {
      if (!controller.signal.aborted) { setChecking(false); checkRequest.current = null; }
    }
  }, [manifest,!!region,starter]);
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
    setSearching(false); setMore(false); setCount(batch); setSelection(null); setOpening(''); setError('');
    return () => { currentSearch.current?.abort(); detailRequest.current?.abort(); };
  }, [key]);
  const exclusions = new Set(excluded.split(',').map(value => value.trim().toLowerCase()).filter(Boolean));
  // Use details already loaded for this release, including any corrected
  // employment terms, even when searching the compact index.
  const loadedById = React.useMemo(() => new Map(jobs.map(job=>[job.id,job])),[jobs]);
  // Only the regional index contains precomputed public requirement groups.
  // Use those even after a compact entry has been replaced with full details.
  const indexById = React.useMemo(()=>new Map((searchResults??[]).map(row=>[row.id,row])),[searchResults]);
  function matchFor(job:any) {
    const row=indexById.get(job.id);
    return estimate?.(list==='feed' && row?.applyUrl===job.applyUrl && row?.matchCriteria ? row : job) ?? null;
  }
  const skipped = new Set(hidden);
  const currentBoards=React.useMemo(()=>currentOpenings(boards.rows,country,now),[boards.rows,country,now]);
  const sources = React.useMemo(()=>{
    if (list!=='feed') return (list==='recent'?recent:saved).map(job=>refreshBookmark(job,currentBoards));
    const publicRows=(searchResults?.map(row=>loadedById.get(row.id) ?? row) ?? jobs)
      .filter(job=>!isExpired(job,now) && withinPublicationWindow(job,now));
    // Independently verified outbound bookmarks are identified by the build.
    // Ignore feed-supplied URLs and recheck expiration in the browser.
    const bookmarkIds=manifest?.employerBookmarks;
    if(region && Array.isArray(bookmarkIds)) {
      for(const opening of employerOpenings(key,now)) {
        if(bookmarkIds.includes(opening.id) && !publicRows.some(row=>row.id===opening.id || row.applyUrl===opening.applyUrl))
          publicRows.push(opening);
      }
    }
    return mergeOpenings(publicRows,currentBoards);
  },[list,recent,saved,searchResults,loadedById,jobs,now,currentBoards,region,key,manifest]);
  const candidates = sources
    .filter(job => (list !== 'feed' || !skipped.has(job.id))
      && (list === 'feed' || country === 'worldwide' || job.countries?.includes(country))
      && (list !== 'feed' || segment !== 'sponsorship' || ['available', 'conditional'].includes(job.sponsorship.status)));
  // Every suggestion starts from the same eligible set. Only the role and
  // query can change, never the employment type, dates or personal filters.
  const [tracking, setTracking] = useState(0);
  const records = React.useMemo(() => readLocal('tracker', []),[tracking]);
  const constraints = {...filter,query:'',role:''};
  const started = records.filter(item=>!['Saved','Interested'].includes(item.status)||item.date||item.interview||item.offer);
  const directOpening = (job:any) => isFollowedOpening(job) || !!reviewDestination(job,now) || !!employerPath(job,now);
  const routeMatches = (job:any) => (!filter.tap || !paired || list!=='feed' || oneTapEligible(job))
    && (!filter.destination || filter.destination==='board' || directOpening(job));
  const missingBoardFacts=list==='feed' && currentBoards.size && !minMatch && !filter.includeUnknown &&
    (filter.workplace || filter.type || filter.minSalary || filter.maxSalary || filter.payPeriod || filter.currency)
    ? candidates.filter(job=>isFollowedOpening(job) && routeMatches(job) && !exclusions.has(job.company.toLowerCase())
      && (!filter.hideApplied || !isTracked(job,started)) && boardFit(job,filter)?.length).length : 0;
  const available = candidates.filter(job => routeMatches(job) && !exclusions.has(job.company.toLowerCase())
    && (!filter.hideApplied || !isTracked(job,started))
    && matchesJob(job,constraints,now));
  const roleFits = (job:any) => matchesJob(job,{role:filter.role,query:filter.query},now);
  // A missing JD is not a 0% match. Offer a deliberate way to inspect
  // unscored direct jobs without silently changing the user's threshold.
  const unscoredDirect = minMatch && list==='feed' && searchResults
    ? available.filter(job=>!hasDescription(job) && roleFits(job) && directOpening(job)).length : 0;
  const eligible = minMatch ? available.filter(filteredMatch) : available;
  const sorted = (items:any[]) => {
    if (list!=='feed') return items;
    // Employer provenance breaks a tie, never a stronger title match.
    const rank=(job:any)=>filter.query.trim() ? 2*searchRelevance(job,filter.query) + Number(isFollowedOpening(job)) :
      isFollowedOpening(job) ? 3 :
      starter && country==='canada' ? (isFollowed(job)?2: Number(['qa','software','ai'].some(role=>matchesJob(job,{role},now)))) : 0;
    const priority=(job:any)=>job.directEmployer ? jobRoute(job,paired,now).priority : 0;
    const ranked=rankListings(items,now,orderByMatch ? matchFor : undefined,order,filter,orderByMatch ? closeness : undefined,rank,priority);
    if (orderByMatch && !sort) {
      // A high score on a month-old posting cannot displace a fresh match.
      const stale=new Set(ranked.filter(job=>['old','older'].includes(postingAge(job,now))));
      ranked.sort((a,b)=>Number(stale.has(a))-Number(stale.has(b)));
    }
    if (filter.destination==='direct' && filter.includeUnknown) {
      const missing=(job:any)=>Number(Boolean(filter.type && !employmentType(job) || filter.workplace && !job.workplace));
      ranked.sort((a,b)=>missing(a)-missing(b));
    }
    return ranked;
  };
  // Preserve employer links and every filter without mixing incomplete
  // entries into jobs that can already be reviewed. An explicit portal
  // search, a link-only result set and saved jobs always show all matches.
  const splitLinks = (items:any[]) => {
    const described = list==='feed' && !filter.destination && !filter.tap ? items.filter(hasDescription) : items;
    const links = items.length - described.length;
    const directLinks = links && searchResults ? items.filter(job=>!hasDescription(job) && directOpening(job)).length : 0;
    const mixed = !!links && !!described.length;
    const shown = mixed && !showLinks ? described : items;
    return {items:sorted(list==='feed' ? hideBoardCopies(shown,directOpening) : shown),links,mixed,directLinks};
  };
  const showLinks=includeLinks ?? (paired || currentBoards.size>0 || !!filter.query.trim() || starter && country==='canada' || (home || sameRegion) && remembered);
  const exact=splitLinks(eligible.filter(roleFits));
  const filtered=exact.items;
  const localJobs = list==='recent'?recent:saved;
  const noMatches = list === 'feed' && !boards.loading && !filtered.length && (!!searchResults || currentBoards.size>0) && !busy && !searching;
  const unconfirmed=noMatches && (filter.type || filter.workplace) && !filter.includeUnknown && candidates.filter(job=>routeMatches(job) &&
    !exclusions.has(job.company.toLowerCase()) && (!filter.hideApplied || !isTracked(job,started)) &&
    matchesJob(job,{...filter,includeUnknown:'yes'},now) && filteredMatch(job)).length;
  // Say how close the nearest jobs are instead of showing an empty page.
  const closest = noMatches && minMatch && estimate ? available.filter(job=>routeMatches(job) && roleFits(job)).map(job=>matchFor(job) ?? 0).filter(score=>score>0 && score<Number(minMatch)) : [];
  const correction = noMatches ? suggestQuery(filter.query,eligible) : '';
  const styles = list==='saved' ? saved.map(job=>job.workplace) :
    [...new Set([...(manifest?.workplaces?.[key] ?? ['remote']),...Array.from(currentBoards.values(),job=>job.workplace)])];
  const remainingTerms = relatedTestingQuery(filter.query);
  const sdet = remainingTerms !== null;
  // Keep the original query, exact count, other terms and filters intact.
  // Related results are a separate view. They never seed the review queue.
  const words=filter.query.trim();
  const relaxedRole=filter.role || (testingQuery(words)?'qa':'');
  const withoutWords=noMatches && words ? eligible.filter(job=>matchesJob(job,{role:relaxedRole},now)) : [];
  const withoutQuery=withoutWords.length;
  // Widen a single facet at a time. Never relax an eligibility constraint,
  // apply the broader query to the queue or change what was typed.
  const roleOnly=noMatches && filter.role && !withoutQuery
    ? eligible.filter(job=>matchesJob(job,{query:words},now)) : [];
  const relaxed=withoutQuery ? withoutWords : roleOnly.length ? roleOnly :
    noMatches && words && !filter.role ? eligible : [];
  const alternatives=splitLinks(relaxed);
  const related=alternatives.items;
  const relaxedLabel=roleOnly.length?'the role family':'the search words';
  // Direct postings often have no description to score. Point to scored
  // matches on job boards under the same filters, never switch by itself.
  const boardScores = orderByMatch && filter.destination==='direct' && searchResults && !minMatch
    ? candidates.filter(job=>hasDescription(job) && !directOpening(job) && !exclusions.has(job.company.toLowerCase())
      && (!filter.hideApplied || !isTracked(job,started)) && matchesJob(job,{...filter,destination:''},now))
      .map(job=>matchFor(job) ?? 0).filter(score=>score>=60) : [];
  const typePrefix = filter.type && !filter.includeUnknown ? filter.type + ' ' : '';
  const showingRelated = explore!==false && related.length > 0;
  const visible = showingRelated ? related : filtered;
  const {links,mixed,directLinks}=showingRelated ? alternatives : exact;
  const place = country === 'worldwide' ? 'worldwide' : 'in ' + countries.get(country);
  function toggleRelated(value:boolean) {
    detailRequest.current?.abort(); setOpening(''); setSelection(null); setCount(batch); setExplore(value);
    requestAnimationFrame(()=>document.getElementById(value?'related-heading':'no-match-heading')?.focus());
  }
  useEffect(() => { setExplore(null); },[key,list,excluded,minMatch,version,manifest?.release]);
  const rows = visible.slice(0,count);
  const active = selection && rows.some(job => job.id === selection.id)
    ? refreshBookmark(selection,currentBoards) : null;
  // A card can launch review without opening a separate detail screen. Keep
  // its estimate bound to that draft while avoiding idle phone previews.
  const highlighted = active ?? (compact ? applying : rows[0]);
  const [topic,setTopic]=useState('Overview');

  // Recheck the selected role against the actual description, including
  // older saved entries that predate compact public criteria.
  const report = React.useMemo(() => selectedResume?.text && highlighted?.description?.trim() &&
    !highlighted.metadataOnly && !highlighted.detailPath
    ? reviewMatch(selectedResume.text,highlighted.description,highlighted.title) : null,
    [selectedResume?.text, highlighted?.description, highlighted?.title, highlighted?.metadataOnly, highlighted?.detailPath]);
  const selectedScore=report?.score ?? null;
  const similar = similarOpenings(highlighted,visible);
  const [previewError,setPreviewError] = useState('');
  // A visible desktop selection should have the same description as an
  // explicitly opened card. Do not load hidden mobile previews or write
  // recent history just because a listing happened to sort first.
  const previewPath = !opening && !applying && list==='feed' && highlighted?.detailPath;
  useEffect(() => {
    if (!previewPath) return;
    const screen=matchMedia('(min-width: 821px)');
    const controller=new AbortController();
    let timer=0;
    function loadPreview() {
      clearTimeout(timer);
      if (!screen.matches) return;
      timer=window.setTimeout(async ()=>{
        setPreviewError('');
        try {
          const page=await getFeedFile(previewPath,controller.signal);
          if (controller.signal.aborted || !screen.matches) return;
          const details=page.find(item=>item.id===highlighted.id && item.applyUrl===highlighted.applyUrl);
          if (!details) throw new Error();
          setSnapshot(current=>current?.index && current.key===key ? {...current,
            index:current.index.map(row=>row.detailPath===previewPath && row.id===details.id &&
              row.applyUrl===details.applyUrl ? {...details,search:row.search} : row)
          } : current);
        } catch {
          if (!controller.signal.aborted) setPreviewError(highlighted.id);
        }
      },200);
    }
    loadPreview();
    screen.addEventListener('change',loadPreview);
    return ()=>{controller.abort();clearTimeout(timer);screen.removeEventListener('change',loadPreview);};
  }, [previewPath,highlighted?.id,highlighted?.applyUrl,key]);

  useEffect(() => { setTopic('Overview'); if (detail.current) detail.current.scrollTop = 0; }, [highlighted?.id]);
  const expired = highlighted && isExpired(highlighted,now);
  const stale = manifest && now - postedTime(manifest.refreshed) > 4 * 3_600_000;
  const newest = manifest?.newestPosted ?? (key === 'worldwide' ? jobs[0]?.posted : undefined);
  const allFailures = Array.isArray(manifest?.failedSources) ? manifest.failedSources.filter(name => typeof name === 'string') : [];
  const failedSources = allFailures.filter(name => !filter.destination ||
    jobCredits.some(([source])=>source===name) === (filter.destination!=='board'));
  const [sourcesOpen,setSourcesOpen]=useState(false);
  const landingTitle = landing && country === initialCountry
    && (!landing.role || filter.role === landing.role) && (!landing.query || filter.query === landing.query)
    && (!landing.location || filter.location === landing.location) ? landing.title : '';
  const heading = matching ? 'My Matches' : segment === 'sponsorship' ? 'Visa sponsorship jobs' : segment === 'remote' ? 'Remote jobs'
    : landingTitle || (initialCountry !== 'worldwide' && country !== 'worldwide' ? 'Jobs in ' + countries.get(country) : 'Find jobs');
  // Fetch the compact regional index, never the selected filters or a resume.
  const hasFilters = Boolean(excluded || minMatch || Object.entries(chosenFilter).some(([field,value]) => value !== defaults[field]));
  // Broaden from an employer page via the existing regional index. Neither
  // a partial employer page nor an ordinary first page covers all matches.
  const changeScope = region && list==='feed' && region.employerPage!==employerDefault;
  const emptyEmployerPage = region?.employerPage && list==='feed' && !candidates.length;
  const needsIndex = (starter && country==='canada' || home && remembered && country!=='worldwide') || orderByMatch || hasFilters || changeScope || emptyEmployerPage || order==='company' || order==='salary' || order==='latest' || showFilters;
  // An application or selected detail belongs to its original feed. Keep it
  // intact until the user closes it or deliberately returns to the results.
  const hold = Boolean(applying || opening || (list === 'feed' && active));
  const target = hold || more ? null : pending;
  const indexed = Boolean(needsIndex || searchResults || searching);
  useEffect(() => {
    if (!target) return;
    const controller = new AbortController();
    setLoading(true); setFeedError('');
    let partial=false;
    getRegion(target,key,indexed,controller.signal,preferEmployers).catch(reason=>{
      // A cold start may have a working first page but a missing compact
      // index. Never replace an existing snapshot with an incomplete update.
      if (controller.signal.aborted || region || !indexed || !target.segments[key]?.length) throw reason;
      partial=true;
      return getRegion(target,key,false,controller.signal);
    }).then(next => {
      if (controller.signal.aborted) return;
      currentSearch.current?.abort(); setSearching(false);
      setSnapshot(next); setPending(null); setNow(Date.now());
      setError(partial?'The search index could not load. You can still browse the listings already displayed.':'');
      if (list === 'feed') setSelection(null);
      if (manifest && target !== manifest) setFeedStatus('Feed updated.');
    }).catch(() => {
      if (controller.signal.aborted) return;
      setPending(null);
      setFeedError(region ? 'Could not load the updated feed. Showing the previous results.' : 'This page of listings could not be loaded.');
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { controller.abort(); setLoading(false); };
  }, [target,key,indexed,preferEmployers]);
  useEffect(() => {
    if (!more || !region) return;
    const file = files[page+1];
    const controller = new AbortController();
    setError('');
    getFeedFile(file,controller.signal).then(incoming => {
      if (controller.signal.aborted) return;
      setCount(previous=>previous+batch);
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
      setExplore(null); setList('feed'); setCount(batch); setNow(Date.now());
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
  function excludedByDetails(details:any, path:string) {
    if (!filter.type || employmentType(details) === filter.type || filter.includeUnknown && !employmentType(details)) return false;
    setSnapshot(current => current?.index ? {...current,index:current.index.map(row =>
      row.id === details.id && row.detailPath === path ? details : row)} : current);
    setError('The posting lists different employment terms. It was removed from these results.');
    return true;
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
        if (!details || details.applyUrl !== job.applyUrl) throw new Error();
        const enriched=enrichOpening(details,currentBoards);
        if (excludedByDetails(enriched,job.detailPath)) { setOpening(''); return; }
        job = enriched;
      } catch {
        if (!controller.signal.aborted) { setOpening(''); setError('This job detail could not be loaded.'); void check(); }
        return;
      }
    }
    setOpening('');
    if (!apply || !matchMedia('(max-width: 820px)').matches) setSelection(job);
    if (apply && !isExpired(job)) {
      if(job.directEmployer && leverDirectory.forPosting(job.applyUrl) && employerPath(job)?.portal==='Lever') {
        const controller=new AbortController();
        detailRequest.current=controller;
        setOpening(job.id);
        const published=await findPublication(job.applyUrl,controller.signal).catch(()=>undefined);
        if(controller.signal.aborted) return;
        setOpening('');
        if(isExpired(job)) return;
        // A board mirror can never supply the documents' job description
        // for an employer send, even when it knows the public Lever URL.
        if(published && published.title===job.title && published.company===job.company) job=published;
      }
      setApplying(job);
    }
    else requestAnimationFrame(() => {
      const panel = detail.current;
      if (!panel) return;
      panel.scrollTop = 0;
      panel.focus({preventScroll:true}); panel.scrollIntoView({block:'start'});
    });
    const next = [job, ...recent.filter(item => item.id !== job.id)].slice(0, 30);
    setRecent(next); saveLocal('recent', next);
  }
  async function toggleSave(job: any) {
    const removing = saved.some(item => item.id === job.id);
    if (job.detailPath && !removing) {
      try {
        const rows = await getFeedFile(job.detailPath);
        const details = rows.find(row => row.id === job.id);
        if (!details || details.applyUrl !== job.applyUrl) throw new Error();
        const enriched=enrichOpening(details,currentBoards);
        if (excludedByDetails(enriched,job.detailPath)) return;
        job = enriched;
      } catch { setError('Could not load this listing to save a copy.'); void check(); return; }
    }
    // Other bookmarks may have changed while this detail page was loading.
    const latest:any[] = readLocal('saved', []);
    const next = removing ? latest.filter(item => item.id !== job.id) :
      latest.some(item => item.id === job.id) ? latest : [...latest, job];
    if (saveLocal('saved', next)) setSaved(next);
    else setError('Your browser could not save this job locally.');
  }
  const sinceInput = useRef<HTMLInputElement>(null);
  function datePosted(value:string) {
    if (value !== 'custom') return set('days', value);
    // Keep the UI-only option out of rolling windows and transferred filters.
    set('since', localDateKey());
    setShowFilters(true);
    requestAnimationFrame(() => sinceInput.current?.focus());
  }
  useEffect(() => {
    const sync = (event:Event) => {
      if (event instanceof PageTransitionEvent && event.persisted) {
        setApplying(null);setInlineQueue(null);setBase(null);setVersion('');setMinMatch('');
      }
      setTracking(n => n + 1);
      setSaved(readLocal('saved', []));
      const stored=readLocal('resumes', []);
      setVersions(stored);
      // A new default in another tab updates the saved choices but must
      // never replace a temporary resume being reviewed here. Profile
      // changes and clear-all still discard private drafts through App.
      const temporary = base?.text && !base.id;
      if (event instanceof PageTransitionEvent && event.persisted ||
          !temporary && event instanceof StorageEvent && ['careerkit:resumes','careerkit:defaultResumeId'].includes(event.key || '')) {
        const next=preferredResume(stored);
        setBase(next);setVersion(next?.id || '');setMinMatch(null);
      }
      setRecent(readLocal('recent', []));
    };
    window.addEventListener('pageshow',sync);
    window.addEventListener('storage',sync);
    return () => { window.removeEventListener('pageshow',sync); window.removeEventListener('storage',sync); };
  }, [base]);
  const advancedCount = Object.keys(defaults).filter(field =>
    !['role','days','query'].includes(field) && chosenFilter[field] !== defaults[field]).length + Number(!!excluded) + Number(!!minMatch);
  function autoApply() {
    const preferences={...selectedFilter, country, excluded, minMatch:minMatch || '70', resumeId:version,
      ...(segment === 'sponsorship' && !filter.sponsorship ? {sponsorship:'available'} : {})};
    // An unsaved resume cannot cross a full-page navigation. Keep this
    // queue in the same document, without serializing the resume.
    if (selectedResume) {
      detailRequest.current?.abort(); setOpening('');setSelection(null);
      setInlineQueue(preferences);
      window.scrollTo(0,0);
      return;
    }
    try {
      sessionStorage.setItem('careerkit:apply-filters', JSON.stringify(preferences));
      location.assign('/apply/#auto');
    } catch { setError('This browser blocked saving your filters. Open Review queue on the Apply page.'); }
  }
  function track() {
    if (trackJob(highlighted) === 'error') setError('Could not save to this browser. Check available storage or add the job in Tracker.');
    setTracking(n => n + 1);
  }
  const sourceLabel=filter.destination==='direct'?(compact?'Direct':'Direct to employer')
    :filter.destination==='board'?'Job boards':filter.destination || (compact?'Sources':'All sources');
  const presets=<SearchPresets value={{filter:selectedFilter,country,excluded,minMatch}} defaults={defaults} restore={preset=>{
          reset();setDefaultSite(false);setIncludeLinks(!preset.filter.destination);
          countrySelected.current=true;setCountry(preset.country);setExcluded(preset.excluded);updateFilter(preset.filter);
          setMinMatch(selectedResume?preset.minMatch:'');setList('feed');
        }}/>;
  const workplaces=['','flexible','remote','hybrid','onsite'].filter(item=>!item||item==='flexible' || styles.includes(item)||filter.workplace===item);
  const workplaceName=item=>item==='flexible'?'Remote or hybrid':employmentLabel(item);
  const filtersButton=<button type="button" className="flight-filters" aria-expanded={showFilters} aria-controls="job-filters" aria-label="More filters" onClick={() => setShowFilters(!showFilters)}>
            <SlidersHorizontal size={17}/><span>Filters</span>{advancedCount ? ' (' + advancedCount + ')' : ''}
          </button>;
  const resumePicker=<ResumeStart base={selectedResume ?? null} versions={versions} onChange={(next,items)=>{
    setBase(next);setVersions(items);setVersion(next?.id || '');setMinMatch(null);
  }}/>;
  const feedInfo=<div className="feed-title">
            {manifest && <details className="refresh">
              <summary>
                <span>Updated <FeedTime value={manifest.refreshed}/></span>
                {(stale || !!failedSources.length) && <span className="feed-stale" role="status">
                  {stale ? 'May be stale' : failedSources.length===1?'1 source delayed':failedSources.length+' sources delayed'}
                </span>}
                <ChevronDown size={13}/>
              </summary>
              <div className="feed-sources" tabIndex={0} role="region" aria-label="Job feed details">
                {paired && compact && <p>Last updated <FeedTime value={manifest.refreshed} full/></p>}
                {stale && <p>Listings may be stale. The last successful refresh was over four hours ago.</p>}
                {!!allFailures.length && <p>Could not refresh {allFailures.join(', ')}. Only earlier listings may be available from those sources.</p>}
                {Number.isFinite(postedTime(newest)) && <strong>Newest worldwide post <FeedTime value={newest}/></strong>}
                <p>Any time includes all current listings in our feeds, regardless of posting date. Coverage includes selected employer postings and job boards. Some daily feeds list only the title, location and employer link.</p>
                <p>Refreshes are scheduled every two hours, with longer intervals for some sources. Runs can be delayed or missed. Jobicy delays listings by 3 hours, Remotive and Remote First Jobs by 24 hours.</p>
                <SourceHealth manifest={manifest}/>
              </div>
            </details>}
            <button title="Check for updates" aria-label="Check for updates" disabled={checking || loading || boards.loading} onClick={() => { boards.refresh();void check(true); }}>
              <RefreshCw size={15}/>
            </button>
          </div>;
  const resultTools=<div className="results-heading">
        <div className="switches">
          <h2><button aria-pressed={list==='feed' && !personal} onClick={()=>switchView(false)}>
            {estimate ? 'Jobs' : 'Latest jobs'}
          </button></h2>
          <h2><a href="/jobs/matches/" aria-current={matching?'page':undefined} onClick={event=>{
            if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey) return;
            event.preventDefault(); switchView(true);
          }}>Matches</a></h2>
          <h2><button aria-pressed={list==='saved'} onClick={()=>{
            detailRequest.current?.abort(); setOpening(''); setList('saved'); setSelection(null);
          }}><Bookmark size={15}/>Saved</button></h2>
        </div>
        <button ref={queueTrigger} className="start-auto" title="Review queue" aria-label="Review queue" onClick={autoApply}><Zap size={15}/>Review queue</button>
      {list==='feed' && <div className="match-order">
        <label><ArrowUpDown size={16}/><span>Sort by</span><select aria-label="Sort by" value={order} onChange={event=>{
          detailRequest.current?.abort();setOpening('');setSelection(null);setCount(batch);
          setSort(event.target.value);
        }}>
          <option value="recommended">Recommended</option>
          <option value="match" disabled={!estimate}>Best resume match</option>
          <option value="latest">Latest jobs</option>
          <option value="company">Company A–Z</option>
          <option value="salary" disabled={!canSortPay}>Highest starting pay</option>
        </select></label>
        <span className={order==='recommended' && filter.destination && filter.destination!=='board' ? 'direct-sort-note' : ''}>{orderByMatch ? 'Highest estimates first. Unscored roles follow, closest titles first.'
          : order==='company' ? 'Alphabetical by employer.'
          : order==='salary' ? 'Starting pay in '+filter.currency+' per '+(filter.payPeriod || 'year')+'. Other periods follow.'
          : order==='latest' ? 'Newest posting dates first. Undated jobs follow.'
          : paired && !filter.destination ? 'Jobs you can apply to here come first, followed by employer forms and job boards.'
          : filter.destination && filter.destination!=='board' ? 'Direct links only. Scoring needs a job description.'
          : preferEmployers && manifest?.employerPages && region ? 'No direct employer feed here. Showing all sources.'
          : 'Employer links first. Older postings follow.'}</span>
      </div>}
      </div>;
  if (inlineQueue) return <div className="wrap apply-page">
    <button type="button" onClick={()=>{
      setInlineQueue(null);setTracking(n=>n+1);
      requestAnimationFrame(()=>queueTrigger.current?.focus());
    }}><ArrowLeft size={16}/> Back to jobs</button>
    <h1 ref={queueHeading} tabIndex={-1}>Review queue</h1>
    <Suspense fallback={<p role="status">Opening your review queue…</p>}>
      <Queue base={selectedResume ?? null} startFilters={inlineQueue} versions={versions} setVersions={setVersions}
        setBase={next=>{setBase(next);setVersion(next?.id || '');setMinMatch('');}}/>
    </Suspense>
  </div>;
  return <>
    <section className={'wrap search-banner'+(heading==='Find jobs'?' front':'')}>
      {heading==='Find jobs' ? <Hero/> : <div className="flight-title"><h1>{heading}</h1></div>}
        <form className="search" onSubmit={event => { event.preventDefault(); void completeSearch(); }}>
          <label className="query"><Search size={19}/><input aria-label="Job title, skill, or company" placeholder="Job title, skill, or company" value={filter.query} onChange={event => set('query', event.target.value)}/></label>
          <label className="country"><MapPin size={18}/><select aria-label="Country" value={country} onChange={event => selectCountry(event.target.value)}>{[...countries].map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select><ChevronDown size={16}/></label>
          <label className="when"><Clock3 size={17}/><select aria-label="Date posted" value={filter.since ? 'custom' : filter.days} onChange={e => datePosted(e.target.value)}>{dateOptions.map(([id,name]) => <option key={id} value={id}>{name}</option>)}</select><ChevronDown size={16}/></label>
          {!compact && filtersButton}
          <button className="primary" aria-label="Search jobs">Search jobs <ArrowRight size={17}/></button>
        </form>
    </section>
    <section className="wrap results" id="results">
      <div className="job-rail">
      {home && list==='feed' && !matching && <FirstSteps home compact={compact} preferences={remembered} resume={selectedResume ?? preferredResume(versions)}/>}
      {home && list==='feed' && !matching && (!paired && !compact || starter && country!=='canada') && <p className="search-guidance">
        {starter ? <>Choose your country, role and work mode. {country==='canada'?'Fresh openings at followed companies come first when available.':'No Canadian feed is available. Showing worldwide listings.'}</> :
          <>Country, role, work mode, job type and pay filters are remembered on this device. <a href="/profile/#preferences">Edit preferences</a></>}
      </p>}
      <div className="flight-tools">
      <div className="search-controls">
        <div className="filter-bar">
          <label><select aria-label="Job role" value={filter.role} onChange={e => set('role',e.target.value)}><option value="">All roles</option>{roleOptions.map(([id,name]) => <option key={id} value={id}>{name}</option>)}</select><ChevronDown size={15}/></label>
          {compact && filtersButton}
          <label className="quick work-mode"><select aria-label="Quick filter by workplace" value={filter.workplace} onChange={e=>set('workplace',e.target.value)}>
            {workplaces.map(item=><option key={item} value={item}>{workplaceName(item)||'Work mode'}</option>)}
          </select><ChevronDown size={15}/></label>
          <label className="quick"><select aria-label="Quick filter by job type" value={filter.type} onChange={e=>set('type',e.target.value)}>
            {['',...employmentOptions].map(item=><option key={item} value={item}>{employmentLabel(item)||'Job type'}</option>)}
          </select><ChevronDown size={15}/></label>
          <button aria-label="Listing sources" className="sources-button" title={"Filter by listing source · "+sourceLabel} aria-expanded={sourcesOpen} aria-controls="source-options" onClick={()=>setSourcesOpen(!sourcesOpen)}>{compact&&<Layers size={17}/>}<span>{sourceLabel}</span><ChevronDown size={15}/></button>
        </div>
        {!compact && presets}
      </div>
      <div className="job-utilities" id="resume-for-jobs" tabIndex={-1}>
        {paired && !matching ? <details className="match-resume">
          <summary><FileText size={15}/> Match resume <ChevronDown size={14}/></summary>
          <p>This selection is for matching. <a href="/profile/#resume">Manage the file sent by Apply in Profile</a>.</p>
          {resumePicker}
        </details> : resumePicker}
        {!compact && feedInfo}
      </div>
      </div>
      <div id="source-options" hidden={!sourcesOpen}>
        <div className="employer-routes">
          <div className="site-switch" role="group" aria-label="Listing sources">
            <button type="button" className="direct-toggle" aria-pressed={!!filter.destination && filter.destination!=='board'}
              onClick={()=>set('destination',filter.destination==='direct' ? '' : 'direct')}>
              {filter.destination && filter.destination!=='board' ? <Check size={16}/> : <ArrowUpRight size={16}/>}
              Direct to employer
            </button>
            <button type="button" aria-pressed={!filter.destination} onClick={()=>set('destination','')}>All sources</button>
          </div>
          <div className="portal-switch" role="group" aria-label="Filter by employer portal">
            {['Greenhouse','Ashby','Lever','Workday','Pinpoint'].map(portal=>
              <button type="button" key={portal} aria-pressed={filter.destination===portal}
                onClick={()=>set('destination',filter.destination===portal?'direct':portal)}>{portal}</button>)}
          </div>
          <EmployerBoards/>
        </div>
      </div>
      </div>
      <div className="job-main">
      {matching && <p className="muted">{selectedResume
        ? minMatch ? 'Showing estimated matches of '+minMatch+'% or more. Jobs without a score are hidden.' : 'Showing all results, including jobs without a score.'
        : 'Add a resume to rank these jobs on your device. Until then you’re browsing all jobs.'}</p>}
      {resultTools}
      <div className="ck-tools">
        {!paired && !sourcesOpen && list==='feed' && (!filter.destination || filter.destination==='direct') &&
          <button className="tap-only" aria-pressed={filter.destination==='direct'} onClick={()=>set('destination',filter.destination==='direct'?'':'direct')}>
            {filter.destination==='direct'?<Check size={14}/>:<ArrowUpRight size={14}/>} Employer links only
          </button>}
        {paired&&list==='feed'&&<button className="tap-only" aria-pressed={!!filter.tap} onClick={()=>{set('tap',filter.tap?'':'yes');}}>{filter.tap?<Check size={14}/>:<Zap size={14}/>} Apply here only</button>}
        {paired && list==='feed' && <>
          <span role="status">
            {boards.loading ? 'Checking followed companies…' :
              boards.expired ? 'Company results expired. Check for updates to refresh.' :
              !boards.total ? 'No companies followed.' :
              boards.failed>0 ? boards.failed+' company feeds unavailable' : ''}
          </span>
          {missingBoardFacts>0 && <small>{missingBoardFacts} {missingBoardFacts===1?'opening lacks':'openings lack'} details needed for your filters.</small>}
          {missingBoardFacts ? <a href="/one-tap/#companies">Review unconfirmed jobs</a> :
            <a href="/one-tap/#companies" aria-label="Followed companies">
              Followed companies{!boards.loading && !boards.expired && !!boards.total && ' · '+boards.total}
            </a>}
        </>}
        {!!recent.length&&<button aria-pressed={list==='recent'} onClick={()=>{setList(list==='recent'?'feed':'recent');setSelection(null);}}>{list==='recent'?'Back to latest':'Recently viewed'}</button>}
        {!!hidden.length&&<button onClick={()=>skip('')}>Restore skipped ({hidden.length})</button>}
        {notice&&<p className="ck-status" role="status">{notice} {notice.includes('Autopilot')&&<a href="/autopilot/">Open Autopilot</a>}</p>}
      </div>
      <Comparison jobs={comparisons} clear={()=>{setComparisons([]);setNotice('');}} match={indexScore}/>
      <div role="status" className="feed-status">
        {feedError || feedStatus}
        {hold && pending && !applying && !opening && <div className="notice">An updated feed is available. <button onClick={() => setSelection(null)}>Refresh listings</button></div>}
      </div>
      <div className="filters panel" id="job-filters" hidden={!showFilters}><div className="fields">

        <label>Company<input maxLength={120} value={filter.company} onChange={e=>set('company',e.target.value)}/></label>
        <label>Skills · all listed<input maxLength={240} placeholder="Python, SQL" value={filter.skills} onChange={e=>set('skills',e.target.value)}/></label>
        <label>Exclude keywords<input maxLength={240} placeholder="Comma separated" value={filter.mustExclude} onChange={e=>set('mustExclude',e.target.value)}/></label>
        <label className="check"><input type="checkbox" checked={!!filter.hideApplied} onChange={e=>set('hideApplied',e.target.checked?'yes':'')}/> Hide applications in progress or sent</label>
        <label className="check"><input type="checkbox" checked={!!filter.includeUnknown} onChange={e=>set('includeUnknown',e.target.checked?'yes':'')}/> Include unconfirmed hours or work arrangements</label>
        <label>Workplace<select value={filter.workplace} onChange={event => set('workplace', event.target.value)}>{workplaces.map(item => <option key={item} value={item}>{workplaceName(item) || 'Any workplace'}</option>)}</select></label>
        {['remote','hybrid','onsite'].some(item=>!styles.includes(item)) && <small className="muted">Only workplace types reported in this selection are shown. An active filter stays visible until cleared.</small>}
        <label>Sponsorship<select value={filter.sponsorship} onChange={event => set('sponsorship', event.target.value)}><option value="">Any status</option>{Object.entries(sponsorshipLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label>Employment type<select value={filter.type} onChange={event => set('type', event.target.value)}>{['', ...employmentOptions].map(item => <option key={item} value={item}>{employmentLabel(item) || 'Any type'}</option>)}</select></label>
        <label>Seniority<select value={filter.level} onChange={event => set('level', event.target.value)}>{['', 'entry', 'experienced', 'senior', 'leadership'].map(item => <option key={item} value={item}>{employmentLabel(item) || 'Any level'}</option>)}</select></label>
        <label>City, province or state<input value={filter.location} onChange={event => set('location', event.target.value)}/></label>
        <label>Industry<input value={filter.industry} onChange={event => set('industry', event.target.value)}/></label>
        <SupportCoverage jobs={list==='feed' && searchResults ? candidates : null} canada={country==='canada'}/>
        <DiscoveryFields value={filter} set={set}/>
        <label>Posted since<input ref={sinceInput} type="date" value={filter.since} onChange={event => set('since', event.target.value)}/></label>
        <label className="check"><input type="checkbox" checked={filter.relocation} onChange={event => set('relocation', event.target.checked)}/> Relocation assistance</label>
        <label>Exclude companies (comma separated)<input value={excluded} onChange={event => setExcluded(event.target.value)} /></label>
        {!!selectedResume && <>
        <label>Minimum resume match (%)<input disabled={!selectedResume} type="number" min="0" max="100" value={minMatch} onChange={event => setMinMatch(event.target.value)}/></label></>}
      </div><div className="actions"><button onClick={() => reset(true,true)}>Clear filters</button><button className="primary" onClick={() => setShowFilters(false)}>Show jobs</button></div></div>
      {(needsIndex || searchResults || list === 'saved' || country !== initialCountry) &&
        <div className="search-summary"><span className="muted results-count" role="status">{searching || opening || busy ? 'Loading…' : list === 'feed' && !searchResults ? rows.length + ' loaded' : showingRelated ? '0 direct matches' : filtered.length + (filtered.length === 1 ? ' result' : ' results')}</span>
          {!searching && !opening && !busy && visible.length>rows.length &&
            <span className="muted page-count">Showing {rows.length} of {visible.length}{showingRelated?' related roles':''}</span>}
          {minMatch && <button className="filter-type" onClick={()=>setMinMatch('')} aria-label="Remove minimum match filter">
            Match ≥ {minMatch}% <X size={13} aria-hidden="true"/></button>}
          {filter.includeUnknown && <button className="filter-type" onClick={()=>set('includeUnknown','')}>Includes unconfirmed terms <X size={13}/></button>}
          {filter.destination && filter.destination!=='direct' && <button className="filter-type" onClick={()=>set('destination','')}>
            {filter.destination==='board'?'Job board':filter.destination} <X size={13} aria-hidden="true"/>
          </button>}
          {filter.type && <button className="filter-type" aria-label={'Remove '+filter.type+' filter'} onClick={()=>set('type','')}>
            {employmentLabel(filter.type)} <X size={13} aria-hidden="true"/>
          </button>}
          {(hasFilters || country !== initialCountry) && <button className="reset" onClick={() => reset(false,true)}>Reset</button>}</div>}
      {!!boardScores.length && !searching && !busy && !showingRelated && <div className="listing-links">
        {boardScores.length} job board {boardScores.length===1?'listing matches':'listings match'} your resume at 60% or more. Best estimate {Math.max(...boardScores)}%.{' '}
        <button className="direct-toggle" onClick={()=>set('destination','')}>Show all sources <ArrowRight size={15}/></button>
      </div>}
      {!!unscoredDirect && !searching && !busy && !showingRelated && <div className="listing-links">
        {unscoredDirect} direct {unscoredDirect===1?'job needs':'jobs need'} a description before scoring.{' '}
        <button className="direct-toggle" onClick={()=>{
          setMinMatch(''); set('destination',filter.destination || 'direct');
        }}>Show direct jobs without a minimum <ArrowRight size={15}/></button>
      </div>}
      {list==='feed' && !!links && mixed && !searching && !busy && <div className="listing-links">
        {!showLinks && directLinks>0 && !showingRelated && <button className="direct-toggle" onClick={()=>set('destination','direct')}>
          <ArrowUpRight size={16}/> Find direct jobs · {directLinks} {directLinks===1?'needs':'need'} a description
        </button>}
        <label className="check"><input type="checkbox" checked={showLinks} onChange={event=>{
          detailRequest.current?.abort();setOpening('');setSelection(null);setCount(batch);setIncludeLinks(event.target.checked);
        }}/> Include {links} {links===1?'link':'links'} without a description{searchResults?'':' on loaded pages'}</label>
      </div>}
      {error && <p role="alert">{error}</p>}
      {showingRelated && <div className="related-banner" role="status">
        <div><h3 id="related-heading" tabIndex={-1}>No exact matches{words && <> for “{words}”</>} {place}</h3>
          <p>Showing {related.length} {typePrefix}{related.length===1?'job':'jobs'} without {relaxedLabel}. Other filters still apply. The review queue keeps your original search.</p>
          {correction && <button onClick={()=>set('query',correction)}>Did you mean {correction}?</button>}
          {!!withoutQuery && <button onClick={()=>set('query','')}>Clear search and show {withoutQuery} {typePrefix}{withoutQuery===1?'job':'jobs'} {place}</button>}
        </div>
        <button onClick={()=>toggleRelated(false)}>Back to search</button>
      </div>}
      <div className={'job-layout' + (!rows.length ? ' no-listings' : '')}>
        <div className="job-list" id="openings">
          {rows.map((job, index) => {
            const score=highlighted?.id===job.id && !highlighted.detailPath ? selectedScore : matchFor(job);
            const featured=index===0 && !active;
            const evidence=score==null?[]:highlighted?.id===job.id && report ? report.breakdown :
              estimate?.explain(indexById.get(job.id)?.matchCriteria ? indexById.get(job.id) : job) ?? [];
            const single=paired && oneTapEligible(job);
            const closed=isExpired(job,now);
            const open=()=>void choose(job);
            return <React.Fragment key={job.id}>
            <article className={'job '+(featured?'spotlight':'listing-row')+(highlighted?.id===job.id?' current':'')}>
            <Brand company={job.company}/>
            <div className="job-body">
              <h3><button className="job-title" data-job-id={job.id} onClick={open}>{job.title}</button></h3>
              <p className="company">{job.company}</p>
            </div>
            <div className="job-facts">
              <JobMeta job={job} filter={filter}/>
              {publishedPay(job) && <p className="salary">{publishedPay(job)}</p>}
              {!featured && score!=null && <div className="row-evidence"><Evidence rows={evidence} excerpt={job.descriptionTruncated}/></div>}
              {['available', 'conditional'].includes(job.sponsorship.status) && <p className="sponsored-role">Visa sponsorship · {sponsorshipLabels[job.sponsorship.status]}</p>}
            </div>
            {score!=null && <strong className="job-estimate" title="Estimated resume-to-job match">
              {score}%<span className="rs-accessible"> estimated resume-to-job match</span><span aria-hidden="true">{featured?'Estimated match':' match'}</span>
            </strong>}
            <button className="save" aria-label={saved.some(item => item.id === job.id) ? 'Unsave' : 'Save'} aria-pressed={saved.some(item => item.id === job.id)} onClick={() => void toggleSave(job)}><Bookmark size={19}/></button>
            <div className="job-date">
              {closed ? <span>Expired</span> : <PostingAge job={job} now={now}/>}
              <SourceLink job={job}/>
            </div>
            {featured && <MatchHighlights job={job} score={score} evidence={evidence} filter={filter} country={country} followed={isFollowed(job)} now={now} hasResume={!!selectedResume} open={open}/>}
            <div className="job-foot">
              {!closed && <div className="job-apply">
                <JobAction job={job} records={records} notice={setNotice} changed={()=>setTracking(n=>n+1)}
                  disabled={opening===job.id} prepare={()=>void choose(job,true)}/>
              </div>}
            </div>
            <JobTools job={job} prepare={!isFollowedOpening(job) && (single || !!employerPath(job,now)) ? ()=>void choose(job,true):null} estimate={score} match={indexScore} status={status} records={records} skip={skip} compare={compare}
              selected={comparisons.some(item=>item.id===job.id)} country={country} queued={queued.has(job.id)} notice={setNotice}/>
            </article>
            </React.Fragment>})}
          {(busy || searching) && list === 'feed' && <p role="status">Loading listings…</p>}
          {noMatches && !showingRelated && <div className="empty search-empty">
            <Search size={22} aria-hidden="true"/>
            <h3 id="no-match-heading" tabIndex={-1}>No matches{filter.query.trim() && <> for “{filter.query.trim()}”</>} {place}{filter.destination && !['direct','board'].includes(filter.destination) ? ' on '+filter.destination : filter.destination==='direct' ? ' with a direct employer link' : ''}</h3>
            <p>Checked {candidates.length} {candidates.length === 1 ? 'listing' : 'listings'} from supported sources{sdet
              ? ' for SDET and equivalent titles. LinkedIn and employer sites may have more openings.'
              : '. Other employers may have openings.'}</p>
            {!showFilters && (filter.sponsorship || filter.permit || filter.lmia) &&
              <SupportCoverage jobs={candidates} canada={country==='canada'}/>}
            {filter.destination && !!(filter.days || filter.since || filter.type || filter.workplace) &&
              <p>Dates, employment type and work style must be stated to match those filters. Choose Any time to include undated jobs.</p>}
            {country==='canada' && filter.destination==='Workday' &&
              <p>Check <a href={manulifeBoard} target="_blank" rel="noopener noreferrer">Manulife’s Workday careers page <ArrowUpRight size={14}/></a> for more openings. You can bring a job link and description back to <a href="/apply/#single">Apply</a>.</p>}
            {!!unconfirmed && <p>There {unconfirmed===1?'is 1 listing':'are '+unconfirmed+' listings'} with an unconfirmed workplace or employment type. Check the employer’s terms before applying.</p>}
            {!!closest.length && <p>Your target is {minMatch}%. The closest {closest.length===1?'job is':'of '+closest.length+' jobs is'} at {closest.reduce((a,b)=>Math.max(a,b))}%.</p>}
            <div className="suggestions">
              {!!closest.length && <button className="primary" onClick={()=>setMinMatch('')}>Show closest matches <ArrowRight size={15}/></button>}
              {!!unconfirmed && <button className="primary" onClick={()=>set('includeUnknown','yes')}>Include {unconfirmed} with unconfirmed terms</button>}
              {filter.destination && <button onClick={()=>set('destination','')}>Search all application sites</button>}
              {correction && <button className="primary" onClick={()=>set('query',correction)}>Did you mean {correction}?</button>}
              {!!related.length && <button className="primary" onClick={() => toggleRelated(true)}>
                Explore {related.length} related {typePrefix}{related.length === 1 ? 'role' : 'roles'} {place} <ArrowRight size={15}/>
              </button>}
              {country !== 'worldwide' && <button onClick={() => {countrySelected.current=true;setCountry('worldwide');}}>
                {filter.destination && !['direct','board'].includes(filter.destination) ? 'Search '+filter.destination+' worldwide' : sdet ? 'Search SDET worldwide' : 'Search worldwide'} <Globe2 size={15}/></button>}
              {!!withoutQuery && <button onClick={() => set('query','')}>Clear search and show {withoutQuery} {typePrefix}{withoutQuery===1?'job':'jobs'} {place}</button>}
              {country === 'canada' && <CanadianSources sdet={sdet}/>}
            </div>
          </div>}
          {!filtered.length && !busy && !searching && list !== 'feed' && <div className="empty"><BriefcaseBusiness/>
            {localJobs.length ? <>
              <h3>No {list} jobs match these filters</h3>
              <p>Clear the search and filters to see all {localJobs.length} {list} {localJobs.length===1?'job':'jobs'}.</p>
              <button onClick={()=>{
                reset(); setCountry('worldwide'); countrySelected.current=true;
                updateFilter({...defaults, workplace:''});
              }}>Show all {list} jobs</button>
            </> : <>
              <h3>No {list} jobs</h3>
              <p>{list==='saved'?'Use the bookmark on a job to save it here and in Apply.':'Open a job to see it here.'}</p>
            </>}
            <button onClick={() => switchView(false)}>Browse jobs</button>
          </div>}
          {!filtered.length && !boards.loading && !noMatches && !busy && !searching && list === 'feed' && region && !searchResults && (!files.length || !candidates.length && page+1>=files.length) && <div className="empty"><BriefcaseBusiness/><h3>No jobs in this feed</h3><p>Try Worldwide or check back after the next refresh.</p></div>}
          {rows.length < visible.length && <button className="load" onClick={() => setCount(count+batch)}>{showingRelated?'Show more related roles':'Show more matches'}</button>}
          {sdet && country === 'canada' && list === 'feed' && !!searchResults && !!filtered.length && rows.length === filtered.length &&
            <details className="panel suggestions coverage">
              <summary>More places to find SDET jobs in Canada</summary>
              <p>These results cover selected employers and job boards. Other employers may have openings.</p>
              <CanadianSources sdet/>
            </details>}
          {list === 'feed' && region && !busy && !searchResults && rows.length===visible.length && page + 1 < files.length && <button className="load" onClick={() => setMore(true)}>Load more listings</button>}
        </div>
        {highlighted && <aside className={'detail' + (active ? ' visible' : '')} tabIndex={-1} ref={detail} aria-label="Job details">
          <button className="back-to-list" onClick={() => {
            const title = Array.from(document.querySelectorAll<HTMLButtonElement>('.job-title')).find(element => element.dataset.jobId === highlighted.id);
            setSelection(null); requestAnimationFrame(() => { title?.focus(); title?.scrollIntoView({block:'center'}); });
          }}><ArrowLeft size={16}/> Back to results</button>
          <div className="detail-top">
            <Brand company={highlighted.company}/>
            <div><h3>{highlighted.title}</h3><strong>{highlighted.company}</strong></div>
          </div>
          <JobMeta job={highlighted} filter={filter}/>
          <p className="salary"><Coins size={16}/> {publishedPay(highlighted) || 'Salary · Not listed'}</p>
          <p className="listing-date"><PostingAge job={highlighted} now={now}/> · {highlighted.source}</p>
          {!highlighted.detailPath && (!hasDescription(highlighted) || highlighted.descriptionTruncated) &&
            <div className="description-warning">
              <p>{highlighted.descriptionTruncated?'Only an excerpt is available.':'The employer’s full description and requirements are unavailable here.'}</p>
              {listingUrl(highlighted) && <a href={listingUrl(highlighted)} target="_blank" rel="noopener noreferrer">
                {directOpening(highlighted)?'Open employer listing':'Open original listing'} <ArrowUpRight size={14}/>
              </a>}
            </div>}
          {selectedScore!=null && <div className="job-estimate match-card">
            <div className="match-ring"><svg viewBox="0 0 48 48" aria-hidden="true">
              <circle cx="24" cy="24" r="21"/><circle cx="24" cy="24" r="21" pathLength={100} strokeDasharray={selectedScore+' 100'}/>
            </svg><strong>{selectedScore}%</strong></div>
            <div> estimated resume-to-job match
              <div className="row-evidence"><Evidence rows={report?.breakdown ?? []} excerpt={highlighted.descriptionTruncated}/></div>
            </div>
          </div>}
          <div className="actions">
            {expired ? <span role="status">Expired</span> :
              <JobAction job={highlighted} records={records} notice={setNotice} changed={()=>setTracking(n=>n+1)} detail
                prepare={()=>void choose(highlighted,true)} disabled={opening===highlighted.id}/>}
            <button className="mobile-bookmark" onClick={()=>void toggleSave(highlighted)}><Bookmark size={15}/> {saved.some(item=>item.id===highlighted.id)?'Unsave':'Save'}</button>
            <div className="detail-links"><SourceLink job={highlighted}/></div>
          </div>
          <div role="group" aria-label="Job information" className="detail-topics">
            {['Overview','Requirements','Source'].map(tab=><button key={tab} aria-pressed={topic===tab} onClick={()=>setTopic(tab)}>{tab}</button>)}
          </div>
          {topic==='Requirements' && <>
          <h4>Skills and eligibility</h4>
          {highlighted.description && <details className="requirements-text"><summary>Read the job description</summary><p className="excerpt">{highlighted.description}</p></details>}
          {!!highlighted.skills?.length ? <p>{highlighted.skills.join(', ')}</p> : <p>Check the full listing for required skills.</p>}

          <p>Visa sponsorship · {sponsorshipLabels[highlighted.sponsorship.status]}</p>
          {highlighted.sponsorship.evidence && <blockquote>{highlighted.sponsorship.evidence}</blockquote>}
          <SupportDetails job={highlighted}/>
          </>}
          {topic!=='Source' && <>
          <PreferenceCheck job={highlighted}/>
          {similar.length>0 && <details className="similar-openings">
            <summary>Similar openings at {highlighted.company} ({similar.length})</summary>
            <p>These separate postings may have different requirements. Compare them before applying twice.</p>
            {similar.map(other => <button key={other.id} onClick={()=>{
              setCount(previous=>Math.max(previous,visible.indexOf(other)+1));
              void choose(other);
            }}>{other.title} · {postedLabel(postedTime(other.posted),now) || other.source} <ArrowRight size={14}/></button>)}
          </details>}
          {highlighted.discoveryEvidence && !!Object.keys(highlighted.discoveryEvidence).length &&
            <details><summary>Workplace and eligibility details</summary>
              {Object.entries(highlighted.discoveryEvidence).map(([field,text])=>
                typeof text==='string' && <p key={field}><strong>{field==='lmia'?'LMIA':field.replace(/([A-Z])/g,' $1')}</strong> · {text}</p>)}
              <p>Confirm work permit conditions with the employer. Sponsorship and immigration approval are separate decisions.</p>
            </details>}
          {(highlighted.location.length > 90 || locationSummary(highlighted)!==highlighted.location) && <details><summary>View all locations</summary><p>{highlighted.location}</p></details>}
          {highlighted.salary?.interval==='hour' && !highlighted.discovery?.commitment &&
            ['full-time','part-time'].includes(employmentType(highlighted)) &&
            <p className="muted">{highlighted.source} lists a {employmentType(highlighted)} schedule with hourly pay. Confirm contract or permanent status with the employer.</p>}
          </>}
          {topic==='Overview' && <>
          <h4>About the role</h4>
          {highlighted.detailPath && (previewError===highlighted.id
            ? <button onClick={() => void choose(highlighted)}>Retry loading description</button>
            : <p role="status">Loading description…</p>)}
          <p className="excerpt">{highlighted.description}{highlighted.descriptionTruncated && '…'}</p>
          {previewError===highlighted.id && <a className="full-listing" href={listingUrl(highlighted)} target="_blank" rel="noopener noreferrer">Read full listing on {portalName(highlighted.applyUrl) || highlighted.source} <ArrowUpRight size={14}/></a>}
          </>}
          {highlighted.relocation === 'available' && <p>Relocation assistance available</p>}
          {topic!=='Requirements' && <SupportDetails job={highlighted}/>}
          <p className="muted">{Number.isFinite(postedTime(highlighted.posted)) && <>Posted <FeedTime value={highlighted.posted} full/> · </>}{highlighted.postedDay && <>Posted {highlighted.postedDay} · </>}{highlighted.directEmployer ? 'Source snapshot' : 'Verified'} <FeedTime value={highlighted.verified} full/>
            {highlighted.expiresAt && !highlighted.sourceSnapshot && <> · Listing expires <FeedTime value={highlighted.expiresAt} full/></>}</p>
          {topic==='Source' && <a className="full-listing" href={listingUrl(highlighted)} target="_blank" rel="noopener noreferrer">View original listing <ArrowUpRight size={14}/></a>}
          <details key={highlighted.id} className="detail-tracking">
            <summary>Application tracking</summary>
            <div className="actions">
            {isTracked(highlighted, records)
              ? <a className="tracked" href="/application-tracker/"><Check size={16}/> In tracker</a>
              : <button onClick={track}><Plus size={16}/> Track application</button>}
            </div>
          </details>
          <JobCredits jobs={[highlighted]}/>
        </aside>}
      </div>
      {compact && <div className="job-utilities feed-foot">{feedInfo}{presets}</div>}
      </div>
      <JobCredits jobs={rows}/>
      <Connection status={status}/>
    </section>
    {applying && <WorkspaceRoute key={applying.id} name="Application editor" backLabel="Back to job"
      onBack={()=>{setApplying(null);setTracking(n=>n+1);}}>
      <Apply key={applying.id} job={applying} country={country} versions={versions} setVersions={setVersions} base={selectedResume ?? null}
        setBase={next=>{setBase(next);setVersion(next?.id || '');if (!next) setMinMatch('');}}
        showDirect={list==='feed' ? ()=>{
          setApplying(null); setTracking(n => n+1); set('destination','direct');
          requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>('.sources-button')?.focus());
        } : undefined}
        close={() => { setApplying(null); setTracking(n => n + 1); }} tracked={isTracked(applying, records)}/>
    </WorkspaceRoute>}
  </>;
}

createRoot(document.getElementById('root')!).render(<App/>);
