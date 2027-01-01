import React, {useEffect,useState} from 'react';
import {ArrowRight,ArrowUpRight,BriefcaseBusiness,CalendarClock,CalendarDays,ClipboardCheck,FileCheck2,LockKeyhole,Pause,Search,Send,ShieldCheck,Sparkles,Zap} from 'lucide-react';
import {checkReminders} from './lib/reminders.mjs';
import {withinPublicationWindow} from './lib/publication-window.mjs';
import {activity,opportunities,strongThreshold,upcomingEvents} from './lib/insights.mjs';
import {Brand} from './brand';
import {getHidden} from './job-actions';
import {locationSummary} from './lib/listing-display.mjs';
import {preferredResume} from './resume-start';
import {getFeedFile,validFeed,feedSignal} from './lib/public-feed';
import {readSession,queueStatus,pauseQueue,activityLabels} from './lib/auto-session';
import {creditsFor} from './lib/job-credits.mjs';
import {countries,matchesListing,safeHttps} from './lib/jobs.mjs';
import {guard} from './lib/records.mjs';
import {readLocal,saveLocal} from './lib/local.mjs';
import {oneTapKey} from './lib/one-tap.mjs';
import ApplyOverview from './one-tap-overview';
import './dashboard.css';
import {FirstSteps} from './first-steps';
import {readJobPreferences} from './lib/job-preferences.mjs';
import {listingMatcher} from './lib/scoring.mjs';

function focusCountry() {
  return readJobPreferences()?.country ?? 'canada';
}
function useRefresh(){
  const [,refresh]=useState(0);
  useEffect(()=>{
    const update=()=>refresh(value=>value+1);
    const timer=setInterval(update,30000);
    window.addEventListener('storage',update);
    window.addEventListener('careerkit:queue',update);
    return ()=>{clearInterval(timer);window.removeEventListener('storage',update);window.removeEventListener('careerkit:queue',update);};
  },[]);
}
const percentage=(value:number|null)=>value===null?'—':value+'%';
export default function Dashboard() {
  useRefresh();
  const records=readLocal('tracker',[]), bank=readLocal('profile',{});
  const base=preferredResume(readLocal('resumes',[]));
  const explain=React.useMemo(()=>base?.text ? listingMatcher(base.text) : null,[base?.text]);
  const country=focusCountry(), threshold=strongThreshold(readLocal('strongThreshold',80));
  const profile=[bank.name||bank.givenName&&bank.familyName,bank.email,bank.tel,bank.city||bank.country,base?.text];
  const completion=profile.filter(Boolean).length*20;
  const [matches,setMatches]=useState<ReturnType<typeof opportunities>|null>(null);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const state=readSession(), queue=queueStatus(state), budget=guard(records,state?.filters);
  const a=activity(records);
  const hour=new Date().getHours();
  const greeting=hour<12?'Good morning':hour<17?'Good afternoon':'Good evening';
  const firstName=(bank.givenName || bank.name || '').trim().split(/\s/)[0];
  const upcoming=upcomingEvents(records).slice(0,2);
  const skipped=JSON.stringify(getHidden());
  const weekly=a.days.reduce((sum,day)=>sum+day.total,0);
  const peak=Math.max(1,...a.days.map(day=>day.total));
  useEffect(()=>{
    setMatches(null); setError('');
    if(!base) return;
    const task=new AbortController();
    (async()=>{
      const response=await fetch('/feed/index.json',{signal:feedSignal(task.signal),cache:'no-store',credentials:'omit',redirect:'error'});
      if(!response.ok) throw new Error();
      const feed=await response.json();
      if(!validFeed(feed)) throw new Error();
      const jobs=feed.indexes[country]?await getFeedFile(feed.indexes[country],task.signal):[];
      if(task.signal.aborted) return;
      const hidden=new Set(JSON.parse(skipped));
      const now=new Date();
      const prefs=readJobPreferences();
      setMatches(opportunities(jobs.filter(job=>withinPublicationWindow(job,+now)&&!hidden.has(job.id)&&(!prefs||matchesListing(job,prefs,+now))),base.text,threshold,now,true));
    })().catch(()=>{if(!task.signal.aborted)setError('This region’s listings could not be loaded. Check your connection and refresh.');});
    return ()=>task.abort();
  },[base?.text,country,threshold,skipped]);
  const metrics=[
    ['New matches today',matches?.fresh,Search,'/jobs/matches/'],
    ['Strong matches',matches?.strong,Sparkles,'/jobs/matches/'],
    ['Ready for review',a.review,ClipboardCheck,'/application-tracker/#review'],
    ['Applied in 7 days',weekly,Send,'/application-tracker/'],
  ] as const;
  const credits=creditsFor(matches?.top?.map(row=>row.job) ?? []);
  const recent=[
    ...records.flatMap(row=>[...(Array.isArray(row.timeline)?row.timeline:[]).filter(e=>e&&typeof e.at==='string'&&typeof e.status==='string'),
        ...(row.pack?.at?[{at:row.pack.at,status:'Documents prepared'}]:[]),
        ...(row.date && !row.timeline?.length?[{at:row.date+'T12:00:00',status:row.status}]:[])]
      .map(event=>({time:Date.parse(event.at),title:row.title+' · '+row.company,status:event.status}))),
    ...(state?.history??[]).map(row=>({time:row.at,title:row.subject||'Autopilot',status:activityLabels[row.action]}))
  ].filter(row=>Number.isFinite(row.time)).sort((a,b)=>b.time-a.time).slice(0,6);
  const paired=!!oneTapKey();
  const details=<div className="ck-grid">
      <div>
        <section className="ck-panel">
          <h2><BriefcaseBusiness size={20}/>Application activity <a href="/application-tracker/">Open tracker <ArrowRight size={15}/></a></h2>
          <div className="ck-week"><strong>{weekly}</strong> submitted in the last 7 days</div>
          <div className="ck-chart">{a.days.map(day=><div key={day.key} title={day.key}><b>{day.total}</b><div className={'bar-track fill-'+Math.round(day.total*10/peak)}/><span>{day.label}</span></div>)}</div>
          <div className="ck-counts">{[['Prepared',a.prepared],['Submitted',a.sent],['Unverified',a.unverified],['Verification needed',a.verification],['Failed',a.failed],['Recruiter contacted',a.contacted],['Interview scheduled',a.interviews],['Offers',a.offers],['Skipped in queue',queue.skipped]].map(([label,count])=><div key={label}>{label}<b>{count}</b></div>)}</div>
          <details><summary>Response and interview rates</summary><p>Recorded responses {percentage(a.responseRate)} · Interview progression {percentage(a.interviewRate)}. These estimates use applicant-reported and receipt-confirmed submissions, including dated assessments, interviews and offers. Later status changes can hide earlier stages. A dash means no submissions.</p></details>
        </section>
        <section className="ck-panel"><h2><CalendarClock size={20}/>Recent activity</h2>
          {recent.length?recent.map((row,i)=><div className="ck-event" key={i}><div><b>{row.title}</b><small>{row.status}</small></div><time>{new Date(row.time).toLocaleDateString()}</time></div>):
            <p>Reviewed documents and queue activity will appear here when you start.</p>}</section>
      </div>
      <div>
        <section className="ck-panel ck-pilot">
          <h2><Zap size={19}/>Local Autopilot <span>{queue.state}</span></h2>
          <p>{queue.state==='Active'?'Your active tab checks matching jobs. Keep that browser open.':'Open Autopilot to set your preferences and review eligible jobs.'} You approve form fields and submit on the employer’s site.</p>
          <div className="ck-event"><b>{queue.waiting} queued</b><b>{Math.max(0,budget.cap-budget.used)} of {budget.cap} left today</b></div>
          {budget.reason&&<p>{budget.reason}</p>}
          <div className="actions"><a className="primary" href="/autopilot/">{queue.state==='Off'?'Set up Autopilot':'Review queue'} <ArrowRight size={16}/></a>
          {queue.state==='Active'&&<button onClick={()=>setNotice(pauseQueue()?'Queue paused.':'Could not pause. Return to the active tab.')}> <Pause size={16}/> Pause</button>}</div>
          {notice && <p role="status">{notice}</p>}</section>
        <section className="ck-panel"><h2><FileCheck2 size={19}/>Profile <strong>{completion}%</strong></h2>
          <progress value={completion} max={100} aria-label="Profile completion"/>
          <p>Based on your name, email, phone, location and default resume.</p>
          <a href="/profile/">Update profile and resume <ArrowRight size={15}/></a></section>
        <section className="ck-panel"><h2><Sparkles size={19}/>Skills to review</h2>
          {matches?.gaps.length ? <><p>Most frequent skills absent from your resume among jobs with some overlap.</p>
          {matches.gaps.map(([skill,count])=><div className="ck-event" key={skill}>{skill}<b>{count} jobs</b></div>)}</> :
          <p>Compare your resume with a listing to see evidence and unverified requirements.</p>}<a href="/resume-studio/">Open Resume Studio <ArrowRight size={15}/></a></section>
      </div>
    </div>;
  return <div className="wrap ck-page ck-home">
    <section className="sky-banner ck-welcome">
      <h1>{firstName ? <>{greeting}, {firstName}.</> : <>Your dashboard.</>}</h1>
      {paired ? <>
        <p>Choose Apply for supported Greenhouse and Ashby jobs. Other forms need your review.</p>
        <a href="/one-tap/" className="primary">View jobs <ArrowRight size={19}/></a>
      </> : a.review ? <>
        <p>{a.review===1 ? 'One application is' : a.review+' applications are'} ready for your review.</p>
        <a href="/application-tracker/#review" className="primary">Review {a.review===1?'application':'applications'} <ArrowRight size={19}/></a>
      </> : <>
        <p>{matches?.strong ? matches.strong+(matches.strong===1?' role meets':' roles meet')+' your '+threshold+'% match target.' : 'Search for jobs and keep track of your next steps.'}</p>
        <a href={matches?.strong?'/jobs/matches/':'/jobs/'} className="primary">{matches?.strong?'View matches':'Find jobs'} <ArrowRight size={19}/></a>
      </>}
    </section>
    <FirstSteps/>
    {paired ? <ApplyOverview/> : <section className="ck-metrics" aria-label="Overview">{metrics.map(([text,value,Icon,path])=>
      <a key={text} href={path}><Icon size={36} aria-hidden="true"/><div>{text}<strong>{value??'—'}</strong></div></a>)}</section>}
    <div id="insights" className="ck-grid ck-highlights">
      <section className="ck-panel">
        <h2>{matches && !matches.strong && matches.top?.length ? 'Closest matches' : 'Top matches'} {matches?.top?.length ? <a href="/jobs/matches/">View all <ArrowRight size={17}/></a> : null}</h2>
        {matches?.top?.map(({job,score})=>{
          const evidence=explain?.explain(job) ?? [];
          const found=evidence.find(item=>item.evidence),gap=evidence.find(item=>!item.evidence);
          return (
          <a className="ck-match" key={job.id} href={safeHttps(job.applyUrl)} target="_blank" rel="noopener noreferrer">
            <Brand company={job.company}/>
            <div><b>{job.title}</b><small>{job.company}{job.location && ' · '+locationSummary(job)} · <span>{job.source} <ArrowUpRight size={14}/></span></small>
            <small>{found?'Evidence · '+found.skill:'No verified requirement'}{gap?' · No evidence for '+gap.skill:''}</small></div>
            <span title="Estimated resume match">{score}% match</span>
          </a>);})}
        <div className="ck-summary" role="status">
          {error || (!base ? <>
            <p>Save a default resume to see your strongest matches in {countries.get(country)}. Your resume is checked on this device.</p>
            <a href="/profile/">Add a resume <ArrowRight size={16}/></a>
          </> : matches ? <>
            {!matches.strong && <p>No jobs currently meet your {threshold}% target.{!!matches.top?.length && ' These are the closest.'}</p>}
            {matches.rated} of {matches.total} active jobs in {countries.get(country)} have a match estimate. <a href="/settings/">Adjust {threshold}% target</a>
          </>:'Estimating matches on this device…')}
        </div>
        {credits.map(([source,label,url,license,licenseName])=>
          <div key={source} className="muted">Filtered and normalized from <a href={url} target="_blank" rel="noopener noreferrer">{label}</a>
            {license && <> (<a href={license} target="_blank" rel="noopener noreferrer">{licenseName}</a>)</>}
          </div>)}
      </section>
      <section className="ck-panel">
        <h2>Up next</h2>
        {upcoming.length ? upcoming.map(({item,kind,day,date})=>
          <div className="ck-next" key={item.id+kind}>
            <time dateTime={date} title={day.toLocaleDateString()}>{day.toLocaleDateString(undefined,{month:'short'})}<b>{day.getDate()}</b></time>
            <div><b>{kind}</b><small>{item.company} · {item.title}</small></div>
          </div>) : <p>No upcoming interviews or follow-ups. Add dates to an application to see them here.</p>}
        <a className="ck-calendar" href="/application-tracker/#calendar"><CalendarDays size={20}/> Open calendar <ArrowRight size={16}/></a>
      </section>
    </div>
    {paired ? <details className="ck-more"><summary>More activity and profile</summary>{details}</details> : details}
  </div>;
}
export function Settings(){
  const [country,setCountry]=useState(focusCountry);
  const [threshold,setThreshold]=useState(String(strongThreshold(readLocal('strongThreshold',80))));
  const [message,setMessage]=useState('');
  const [alerts,setAlerts]=useState(()=>readLocal('reminders',false)===true);
  const [alertMessage,setAlertMessage]=useState('');
  async function notifications(enabled:boolean) {
    try {
      if(enabled && (!('Notification' in window) || await Notification.requestPermission()!=='granted')) {
        setAlertMessage('Desktop notifications are unavailable. Check Tracker for reminders.');return;
      }
      if(!saveLocal('reminders',enabled)) throw new Error();
      setAlerts(enabled); setAlertMessage(enabled?'Reminders enabled while AspirantsForYou is visible.':'Tracker reminders disabled.');
      if(enabled) checkReminders();
      else localStorage.removeItem('careerkit:reminderCounts');
    } catch {setAlertMessage('Could not change notifications. Check browser permissions and storage.');}
  }
  return <div className="wrap ck-page"><div className="ck-title"><h1>Settings</h1></div>
    <div className="ck-grid"><div>
    <form className="ck-panel" onSubmit={e=>{e.preventDefault();setMessage(saveLocal('strongThreshold',Number(threshold))&&saveLocal('focusCountry',country)?'Preferences saved on this device.':'Could not save. Check storage.');}}>
      <h2><Search size={18}/>My Matches</h2>
      <label>Region<select value={country} onChange={e=>setCountry(e.target.value)}>{[...countries].map(([id,label])=><option value={id} key={id}>{label}</option>)}</select></label>
      <label>Strong resume match (%)<input type="number" required min="1" max="100" value={threshold} onChange={e=>setThreshold(e.target.value)}/></label>
      <p>This controls your dashboard and My Matches. Estimates with fewer than five criteria are capped between 50% and 79%. Your <a href="/autopilot/">Autopilot preferences</a> are separate.</p>
      <button className="primary">Save preferences</button><p role="status">{message}</p></form>
    <section className="ck-panel"><h2><CalendarClock size={18}/>Tracker reminders</h2>
      <p>Show counts for interviews and follow-ups today, reviews, verifications, confirmations, failures and daily limits. Your device may display these on a lock screen. Requires an open, visible tab.</p>
      <label className="check"><input type="checkbox" checked={alerts} onChange={e=>void notifications(e.target.checked)}/>Enable desktop reminders</label>
      <span role="status">{alertMessage}</span>
    </section>
    <section className="ck-panel"><h2><LockKeyhole size={18}/>Privacy &amp; data</h2>
      <p>This device stores saved information in your browser profile. Shared devices can expose it to other people. Download a backup before clearing site data.</p>
      <div className="actions"><button onClick={()=>document.querySelector<HTMLDialogElement>('.privacy-panel')?.showModal()}>Export or clear local data</button><a href="/profile/">Profile backups</a></div>
    </section></div>
    <div><section className="ck-panel"><h2><ShieldCheck size={19}/>Desktop extension</h2><p>Open Jobs in desktop Chrome to check the connection. The paired extension runs on the Jobs and Autopilot pages only. Each employer tab requires separate approval.</p>
      <a href="/help/#extension">Installation and checksum <ArrowRight size={15}/></a></section>
    <section className="ck-panel"><h2><Zap size={18}/>Application modes</h2><p><b>Manual</b> · Prepare and download documents for one job.</p>
      <p><b>Copilot</b> · Review a supported application with the desktop extension and approve form fields.</p><p><b>Local Autopilot</b> · Find and prepare a review queue while this browser is available. You handle verification and final submission.</p>
      <div className="actions"><a href="/apply/">One job</a><a href="/jobs/#direct">Direct jobs</a><a href="/autopilot/">Autopilot</a></div>
    </section></div></div></div>;
}
