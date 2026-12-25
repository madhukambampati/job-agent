import React, {useEffect,useState} from 'react';
import {ArrowRight,ArrowUpRight,BriefcaseBusiness,CalendarClock,CircleCheck,ClipboardCheck,FileCheck2,LockKeyhole,Pause,Search,ShieldCheck,Sparkles,Zap} from 'lucide-react';
import {checkReminders} from './lib/reminders.mjs';
import {withinPublicationWindow} from './lib/publication-window.mjs';
import {activity,opportunities,strongThreshold} from './lib/insights.mjs';
import {preferredResume} from './resume-start';
import {getFeedFile,validFeed,feedSignal} from './lib/public-feed';
import {readSession,queueStatus,pauseQueue,activityLabels} from './lib/auto-session';
import {countries} from './lib/jobs.mjs';
import {guard} from './lib/records.mjs';
import {readLocal,saveLocal} from './lib/local.mjs';
import './dashboard.css';

function focusCountry() {
  const value=readLocal('focusCountry','worldwide');
  return countries.has(value)?value:'worldwide';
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
  const country=focusCountry(), threshold=strongThreshold(readLocal('strongThreshold',80));
  const profile=[bank.name||bank.givenName&&bank.familyName,bank.email,bank.tel,bank.city||bank.country,base?.text];
  const completion=profile.filter(Boolean).length*20;
  const [matches,setMatches]=useState<ReturnType<typeof opportunities>|null>(null);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const state=readSession(), queue=queueStatus(state), budget=guard(records,state?.filters);
  const a=activity(records);
  const today=new Date().toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'});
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
      if(!task.signal.aborted) setMatches(opportunities(jobs.filter(job=>withinPublicationWindow(job)),base.text,threshold));
    })().catch(()=>{if(!task.signal.aborted)setError('This region’s listings could not be loaded. Check your connection and refresh.');});
    return ()=>task.abort();
  },[base?.text,country,threshold]);
  const metrics=[
    ['New matches today',matches?.fresh,Sparkles,'/jobs/matches/'],
    ['Strong matches',matches?.strong,Search,'/jobs/matches/'],
    ['Awaiting review',a.review,ClipboardCheck,'/application-tracker/'],
    ['Submitted',a.sent,CircleCheck,'/application-tracker/'],
  ] as const;
  const recent=[
    ...records.flatMap(row=>[...(Array.isArray(row.timeline)?row.timeline:[]).filter(e=>e&&typeof e.at==='string'&&typeof e.status==='string'),
        ...(row.pack?.at?[{at:row.pack.at,status:'Documents prepared'}]:[]),
        ...(row.date && !row.timeline?.length?[{at:row.date+'T12:00:00',status:row.status}]:[])]
      .map(event=>({time:Date.parse(event.at),title:row.title+' · '+row.company,status:event.status}))),
    ...(state?.history??[]).map(row=>({time:row.at,title:row.subject||'Autopilot',status:activityLabels[row.action]}))
  ].filter(row=>Number.isFinite(row.time)).sort((a,b)=>b.time-a.time).slice(0,6);
  return <div className="wrap ck-page">
    <div className="ck-title"><div><div className="eyebrow">{today}</div><h1>Dashboard</h1></div>
      <a href="/jobs/" className="primary"><Search size={17}/>Find jobs</a></div>
    <section className="ck-metrics" aria-label="Overview">{metrics.map(([text,value,Icon,path])=>
      <a key={text} href={path}><div><Icon size={18}/>{text}</div><strong>{value??'—'}</strong><ArrowUpRight size={17}/></a>)}</section>
    <p className="muted ck-summary" role="status">{error || (!base ? <>Add a <a href="/profile/">default resume</a> to see new and strong matches.</> : matches ?
      <>{matches.rated} of {matches.total} active jobs in {countries.get(country)} have a match estimate. Strong matches meet your <a href="/settings/">{threshold}% minimum</a>. Today uses confirmed posting times.</>:'Estimating matches on this device…')}</p>
    <div className="ck-grid">
      <div>
        <section className="ck-panel">
          <h2><BriefcaseBusiness size={20}/>Application activity <a href="/application-tracker/">Open tracker <ArrowRight size={15}/></a></h2>
          <div className="ck-week"><strong>{weekly}</strong> submitted in the last 7 days</div>
          <div className="ck-chart">{a.days.map(day=><div key={day.key} title={day.key}><b>{day.total}</b><div className={'bar-track fill-'+Math.round(day.total*10/peak)}/><span>{day.label}</span></div>)}</div>
          <div className="ck-counts">{[['Prepared',a.prepared],['Unverified',a.unverified],['Verification needed',a.verification],['Failed',a.failed],['Recruiter contacted',a.contacted],['Interview scheduled',a.interviews],['Offers',a.offers],['Skipped in queue',queue.skipped]].map(([label,count])=><div key={label}>{label}<b>{count}</b></div>)}</div>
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
    </div>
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
