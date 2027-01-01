import {ApplyAlerts} from './apply-alerts';
import {SavedAnswers} from './saved-answers';
import {Questions} from './owner-questions';
import {CompletedForm} from './completed-form';
import {EmployerQuestions} from './employer-questions';
import {sendStatus} from './lib/send-status.mjs';
import {recallReview,discardReview} from './lib/reviewed-send.mjs';
import {FinishByHand,ReviewedFiles,humanCheck,reviewed} from './finish-by-hand';
import React,{useEffect,useState} from 'react';
import {FileText,Link2,ListChecks,Puzzle,Settings2,Smartphone,UserRound,Zap} from 'lucide-react';
import {active,allStopped,apply,applyTarget,applyUsage,cancel,deviceLink,dropOthers,finished,groupOf,linkJob,listingFor,oneTapKey,readResume,readSetup,resumeFile,saveSetup,setupReady,stopAll,watchDevice} from './lib/one-tap.mjs';
import {useTapResults} from './use-tap-results';
import {readApplicationPreferences} from './lib/job-preferences.mjs';
import {OneTapButton} from './one-tap-button';
import {forgetTap,pendingTap,selectedJob} from './lib/pending-tap.mjs';
import {feedSignal,getFeedFile,validFeed} from './lib/public-feed';
import {postingAge} from './lib/discovery.mjs';
import {CompanySettings,JobList,useCompanies} from './one-tap-companies';
import {AutoApply} from './one-tap-auto';
import {ApplyTiles} from './one-tap-overview';
import {applySummary,stateLog} from './lib/apply-summary.mjs';
import {states} from '../cloud/request.mjs';
import {AlreadyApplied} from './one-tap-history';
import {companyId,syncAuto} from './lib/one-tap-boards.mjs';
import {readLocal} from './lib/local.mjs';
import {localDateKey} from './lib/calendar.mjs';
import {OwnerFacts} from './owner-facts';
import ReplySetup,{Replies} from './reply-alerts';
import {FollowUp} from './follow-up';
import {OwnerAccess,ownerSignIn} from './owner-access';
import Profile from './profile';
import './dashboard.css';
import './one-tap.css';

const contact=[['givenName','First name','given-name'],['familyName','Last name','family-name'],['email','Email','email'],['tel','Phone','tel'],
  ['street','Street address (optional)','address-line1'],['postalCode','Postal code (optional)','postal-code'],['city','City','address-level2'],['province','Province','address-level1'],['country','Country','country-name'],
  ['linkedin','LinkedIn URL (optional)','url'],['github','GitHub URL (optional)','url'],['portfolio','Portfolio URL (optional)','url']];
const help={
  captcha:'The employer site showed a human check. Open the form and finish it yourself.',
  code:'A verification code is required. Check the employer form yourself.',
  login:'This employer needs a sign-in. Open the form and apply there.',
  manual:'This form asks about automated applications, or has a question the app could not read. Open the form and apply yourself.',
  attachment:'The form could not accept the selected documents. It may have no place for a cover letter. Nothing was submitted.',
  closed:'The job page is gone. It may be filled.',
  unavailable:'The form did not open. Nothing was submitted. Try again, or open the form.',
  changed:'The form changed while filling. Nothing was submitted. Open the form.',
  invalid:'The employer form did not accept a value. Open the form and check it.',
  refused:'The employer site blocked this application as possible spam. Open the form if you still want to apply.',
  repeat:'This company has a job with the same title in your Already applied list. Nothing was submitted.',
  unconfirmed:'No confirmed receipt. Check the employer portal or your email before taking further action.',
  expired:'It did not start in time. Nothing was submitted. Try again.',
};
// The filled form is still open in Chrome on the owner's laptop.
const onLaptop={
  opened:'The job is open on your laptop. Sign in there. The extension fills the pages it can read. Check each page and submit it yourself.',
  captcha:'The filled form is open on your laptop. Complete the human check there, then press Submit application.',
  login:'The form is open on your laptop. Sign in there and apply.',
  changed:'The form on your laptop changed while filling. Check it there. Nothing was submitted.',
  invalid:'The form on your laptop did not accept a value. Fix it there and press Submit application.',
  unconfirmed:'Submit was pressed on your laptop but no confirmation page appeared. Check that tab and your email before you apply again.',
  expired:'Your laptop was not on for 14 days. Nothing was submitted. Try again.',
};
const tabs=[['jobs','Jobs',Zap],['applications','Applications',ListChecks],['settings','Settings',Settings2]] as const;
// Old links and the count tiles point at a part of a tab.
const spots={jobs:'jobs',companies:'jobs',applications:'applications',applied:'applications',progress:'applications',needs:'applications',failed:'applications',settings:'settings',replies:'applications','reply-alerts':'settings'};
const spotNow=()=>{const spot=location.hash.slice(1);return Object.hasOwn(spots,spot)?spot:'';};
const byHand=['opened','captcha','code','login','manual','changed','invalid','unconfirmed'];
const retry=['attachment','unavailable','expired'];
const note=job=>job.attempted?'A check appeared after Submit. Look for a receipt before taking any further action. Automatic retry is blocked.':job.stopped?'Auto-apply was changed or stopped before this was sent. Nothing was submitted. Open the form if you still want to apply.':job.laptop?onLaptop[job.state]??help[job.state]:help[job.state];



function JobLink({applied}) {
  const [url,setUrl]=useState(''); const [canada,setCanada]=useState(false); const [sending,setSending]=useState(false); const [message,setMessage]=useState('');
  return <section className="ck-panel"><h2><Link2 size={18}/>Have a job link?</h2>
    <p>This shortcut sends your approved original file and answers to the selected form through your private cloud service. For tailoring and document review, start on Jobs.</p>
    <form className="ot-link" onSubmit={async event=>{event.preventDefault();setSending(true);setMessage('');
      try{await apply(linkJob(url,canada));setUrl('');setMessage('Applying. The result appears in Applications.');applied();}catch(reason){setMessage(reason.message);}finally{setSending(false);}}}>
      <label>Paste its Greenhouse or Ashby link<input type="url" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://jobs.ashbyhq.com/…"/></label>
      <label className="check"><input type="checkbox" checked={canada} onChange={e=>setCanada(e.target.checked)}/>This job is in Canada</label>
      <button className="primary" disabled={sending||!url.trim()}><Zap size={15}/> Apply</button></form>
    <p role="status">{message}</p></section>;
}

const withLetter=job=>!!reviewed(job)?.cover;

// The last 30 days for each application system. The service keeps a record that long.
function Results({jobs}) {
  return <details className="ot-details"><summary>Results by application system</summary>
    <p>Confirmed means the employer’s page showed a receipt or a receipt email arrived. Not confirmed means Submit was pressed without either.</p>
    <div className="ot-table"><table><thead><tr>{['System','Started','Confirmed','Not confirmed','Needs you','Failed','In progress'].map(name=><th key={name} scope="col">{name}</th>)}</tr></thead>
      <tbody>{applySummary(jobs).map(row=><tr key={row.system}><th scope="row">{row.system}</th>{[row.total,row.confirmed,row.unconfirmed,row.needs,row.failed,row.open].map((value,index)=><td key={index}>{value}</td>)}</tr>)}</tbody></table></div></details>;
}

function Applications({results}) {
  const {jobs,error,setError,again}=results;
  const act=work=>Promise.resolve().then(work).then(again,reason=>setError(reason.message));
  if(!jobs) return <section className="ck-panel"><h2><ListChecks size={18}/>Applications</h2><p role="status">{error||'Loading…'}</p></section>;
  const groups=[['Needs you','needs'],['In progress','progress'],['Failed','failed'],['Submitted','submitted']].map(([title,id])=>[title,id,jobs.filter(job=>groupOf(job)===(id==='submitted'?'applied':id))] as const);
  return <><Replies/><ApplyTiles jobs={jobs}/><section className="ck-panel ot-list"><h2><ListChecks size={18}/>Applications</h2>
    {error&&<p role="alert">{error}</p>}
    {applyUsage&&<p className="muted">Sent or waiting: {applyUsage.day} of {applyUsage.dailyLimit} in 24 hours, {applyUsage.month} of {applyUsage.monthlyLimit} in 30 days.</p>}
    {!jobs.length&&<p>Nothing yet. Open <a href="#jobs">Jobs</a> and tap <b>Apply</b>.</p>}
    {groups.map(([title,id,rows])=>!!rows.length&&<div key={id} id={id}><h3>{title} ({rows.length})</h3>{rows.map(job=><article key={job.id} data-state={job.state}>
      <strong>{job.title}</strong><span>{job.company} · {job.laptop&&job.state==='queued'?'Waiting for your laptop':sendStatus(job)}{job.auto?' · Auto-apply':''}{job.match!=null?' · '+job.match+'% match':''} · {new Date(job.updated).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</span>
      {humanCheck(job)?<FinishByHand job={job}/>:note(job)&&<p>{note(job)}</p>}
      {job.state==='questions'&&<Questions record={job} done={again}/>}
      {job.state==='review'&&<CompletedForm record={job} done={again}/>}
      {stateLog(job).length>1&&<details className="ot-details ot-log"><summary>What happened</summary><ol>{stateLog(job).map(({state,at},index)=><li key={index}>{states[state]} <time>{new Date(at).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</time></li>)}</ol></details>}
      <div className="actions">
        {!active(job.state)&&job.state!=='submitted'&&!job.attempted&&!humanCheck(job)&&!['unconfirmed','review'].includes(job.state)&&<a href={applyTarget(job.url)?.url} target="_blank" rel="noopener noreferrer">Open form</a>}
        {job.laptop&&byHand.includes(job.state)&&<button onClick={()=>void act(()=>finished(job))}>I submitted it</button>}
        {!job.laptop&&retry.includes(job.state)&&!(job.state==='attachment'&&withLetter(job))&&<button onClick={()=>void act(()=>apply(listingFor(job),job.again,[],recallReview(job)))}>Try again</button>}
        {!job.laptop&&job.state==='attachment'&&withLetter(job)&&<button onClick={()=>void act(()=>{const {cover,coverText,...rest}=recallReview(job);return apply(listingFor(job),job.again,[],rest);})}>Try again without the cover letter</button>}
        {!job.laptop&&!humanCheck(job)&&['captcha','code','login','manual','changed','invalid'].includes(job.state)&&<ReviewedFiles job={job}/>}
        {job.state==='submitted'&&<FollowUp item={{title:job.title,company:job.company,url:job.url,date:localDateKey(new Date(job.updated))}}/>}
        {job.state==='repeat'&&<button onClick={()=>void act(()=>apply(listingFor(job),true,[],recallReview(job)))}>Apply anyway</button>}
        {job.state==='queued'&&<button onClick={()=>void act(async()=>{await cancel(job.id);discardReview(job.key);})}>Cancel</button>}
        {!active(job.state)&&<button onClick={()=>void act(async()=>{await cancel(job.id);discardReview(job.key);})}>{job.state==='review'||job.held?'Cancel application':'Remove from list'}</button>}
      </div></article>)}</div>)}
  {!!jobs.length&&<Results jobs={jobs}/>}</section><AlreadyApplied changed={again}/></>;
}

function Setup({saved:finished}) {
  const saved=()=>{finished();if(setupReady()) syncAuto().catch(reason=>setMessage('Saved here. Auto-apply was not updated. '+reason.message));};
  const [started]=useState(setupReady); const [setup]=useState(readSetup); const [person,setPerson]=useState<Record<string,string>>(setup.person);
  const [profile]=useState(readApplicationPreferences);
  // Only suggest values for an unsaved setup. A search floor or a profile
  // note about immigration never grants permission to answer a declaration.
  const [facts,setFacts]=useState<Record<string,any>>(()=>started?setup.facts:{salary:profile.salary,start:profile.notice,...setup.facts});
  const [resume,setResume]=useState(readResume); const [approved,setApproved]=useState(setup.approved); const [message,setMessage]=useState('');
  return <form className="ck-panel ot-setup" onSubmit={event=>{
    event.preventDefault();
    if(!resume){setMessage('Add your resume file.');return;}
    const latest=readSetup();
    if(JSON.stringify(latest.binding)!==JSON.stringify(setup.binding)){setMessage('Your profile changed. Reload before saving.');return;}
    if(!saveSetup(resume,{...latest,person,facts,approved})){setMessage('The browser could not save this setup. Check your available storage.');return;}
    if(!approved){setMessage('Saved. Tick the last box to turn on Apply.');saved();return;}
    setMessage(setupReady()?'Saved. Apply is on.':'Check your name, email, phone and links.');saved();
  }}>
    <h2><UserRound size={18}/>{started?'Resume and answers':'One-time setup'}</h2>
    <label className="ot-file"><FileText size={16}/>{resume?'Resume: '+resume.name:'Add resume (PDF or DOCX, under 1 MB)'}<input type="file" accept=".pdf,.docx" onChange={async event=>{
      const file=event.target.files?.[0]; if(!file) return;
      try{setResume(await resumeFile(file));setMessage('');}catch(reason){setMessage(reason.message);}
    }}/></label>
    <p>Employers get this exact file. The text used for matching in Profile cannot replace an original PDF or DOCX.</p>
    <div className="ot-fields">{contact.map(([key,label,complete],i)=><label key={key}>{label}<input required={i<4} type={key==='email'?'email':key==='tel'?'tel':'text'} autoComplete={complete} maxLength={240} value={person[key]??''} onChange={e=>setPerson({...person,[key]:e.target.value})}/></label>)}</div>
    <h3>Common questions</h3>
    <p>Tick only what is true. If you leave one blank, the app asks you for that job.</p>
    {(profile.authorization||profile.sponsorship)&&<p>From your Profile for review · {[profile.authorization,profile.sponsorship].filter(Boolean).join(' · ')}. Confirm the relevant statements below.</p>}
    <OwnerFacts facts={facts} setFacts={setFacts}/>
    {(profile.salary||profile.notice)&&<p>Profile · {[profile.salary,profile.notice].filter(Boolean).join(' · ')}. Check your answers before saving.</p>}
    <div className="ot-fields"><label>Salary expectation<input maxLength={240} placeholder="Example: 95000 CAD" value={facts.salary??''} onChange={e=>setFacts({...facts,salary:e.target.value})}/></label>
      <label>When can you start?<input maxLength={240} placeholder="Example: 2 weeks notice" value={facts.start??''} onChange={e=>setFacts({...facts,start:e.target.value})}/></label>
      <label>How did you hear about jobs?<input maxLength={240} placeholder="Example: Job board" value={facts.source??''} onChange={e=>setFacts({...facts,source:e.target.value})}/></label>
      <label>Current or most recent employer<input maxLength={240} value={facts.employer??''} onChange={e=>setFacts({...facts,employer:e.target.value})}/></label></div>
    <label className="check ot-approve"><input type="checkbox" checked={approved} onChange={e=>setApproved(e.target.checked)}/><span>After I approve a job, fill the employer’s form and press Submit for me. My resume and answers go through my private Cloudflare service for that job and are deleted from it after the attempt.</span></label>
    <button className="primary">Save</button><p role="status">{message}</p>
  </form>;
}

function DeviceLink() {
  const [link,setLink]=useState(''); const [error,setError]=useState('');
  return <section className="ck-panel"><h2><Smartphone size={18}/>Another device</h2><p>Create a link and open it on your other device within 10 minutes. It works once. Keep it private.</p>
    <button onClick={()=>deviceLink().then(setLink,reason=>setError(reason.message))}>Create link</button>{link&&<p><input readOnly aria-label="Device link" value={link} onFocus={e=>e.target.select()}/></p>}{error&&<p role="alert">{error}</p>}</section>;
}

async function currentPosting(selection,signal:AbortSignal) {
  const response=await fetch('/feed/index.json',{signal:feedSignal(signal),credentials:'omit',redirect:'error',cache:'no-store'});
  if(!response.ok) return null;
  const feed=await response.json();
  if(!validFeed(feed)) return null;
  const region=feed.segments[selection.country]?.length ? selection.country : 'worldwide';
  return selectedJob(selection,await getFeedFile(feed.indexes[region],signal));
}

function SelectedJob({selection,from,dismiss,applied}) {
  const [posting,setPosting]=useState<any>();
  const [message,setMessage]=useState('');
  const {followedId}=selection;
  useEffect(()=>{
    if(followedId) return;
    const check=new AbortController();
    void currentPosting(selection,check.signal).catch(()=>null).then(job=>{
      if(!check.signal.aborted) setPosting(job);
    });
    return ()=>check.abort();
  },[selection]);
  // Reuse the current Jobs tab board response. Never use a form URL supplied
  // by tab storage, and never send an extra request to a followed employer.
  let job=posting;
  if(followedId) {
    const board=from.boards[followedId];
    if(!from.list.some(company=>companyId(company)===followedId)) job=null;
    else if(board) job=selectedJob(selection,board.jobs??[],followedId);
  }
  return <section className="ck-panel ot-list" aria-label="Selected job"><h2>Selected job</h2>
    {job===undefined ? <p role="status">Checking the posting…</p> : !job
      ? <p role="status">We couldn’t verify this posting. <a href="/jobs/">Choose a job again</a>.</p>
      : <article><strong>{job.title}</strong>
        <span>{[job.company,job.location,selection.key.startsWith('greenhouse:')?'Greenhouse':'Ashby'].filter(Boolean).join(' · ')}</span>
        {['old','older'].includes(postingAge(job))&&<span><b className="ot-new">Over 30 days old</b></span>}
        <span><a href={followedId?job.readUrl:job.applyUrl} target="_blank" rel="noopener noreferrer">Read job</a></span>
        <OneTapButton job={job} notice={setMessage} changed={()=>{}} applied={()=>{forgetTap();applied();}}
          stillOpen={()=>Boolean(selectedJob(selection,[job],followedId))}/>
        {message&&<p role="status">{message}</p>}</article>}
    <button onClick={dismiss}>Dismiss selected job</button>
  </section>;
}

// One control over single applications, approved forms and Auto-apply.
function StopAll({changed}:{changed:()=>void}) {
  const [busy,setBusy]=useState(false);
  const set=async(value:boolean)=>{
    setBusy(true);
    try {await stopAll(value);changed();} catch(error) {alert((error as Error).message);} finally {setBusy(false);}
  };
  return <section className="ck-panel"><h2>Stop all applying</h2>
    <p>{allStopped?'Nothing is checked or sent. Waiting applications and your settings are kept until they expire.':'Stops Auto-apply and every application that is waiting. If Submit was already pressed, that one cannot be called back.'}</p>
    <button disabled={busy} onClick={()=>void set(!allStopped)}>{allStopped?'Turn on again':'Stop everything'}</button>
  </section>;
}

// For a lost or sold phone or laptop.
function OtherDevices() {
  const [message,setMessage]=useState(''); const [busy,setBusy]=useState(false);
  return <section className="ck-panel"><h2>Connected devices</h2>
    <p>Lost a phone or laptop? Disconnect every device except this one. They lose access to your applications at once. The desktop extension also has to be connected again.</p>
    <button disabled={busy} onClick={()=>{if(!confirm('Disconnect every other device and the desktop extension?'))return;setBusy(true);
      dropOthers().then(count=>setMessage(count?count+(count===1?' device':' devices')+' disconnected.':'No other device is connected.'),error=>setMessage(error.message)).finally(()=>setBusy(false));}}>Disconnect other devices</button>
    <p role="status">{message}</p></section>;
}

function Workspace() {
  const [spot,setSpot]=useState(()=>spotNow()||'jobs'); const [turn,setTurn]=useState(0); const [ready,setReady]=useState(setupReady);
  const [selection,setSelection]=useState(()=>pendingTap());
  const dismiss=()=>{forgetTap();setSelection(null);};
  useEffect(()=>{
    if(!selection) return;
    const timer=setTimeout(dismiss,selection.until-Date.now());
    return ()=>clearTimeout(timer);
  },[selection]);
  // The address keeps the tab, so a reload opens the same one.
  const keep=now=>history.replaceState(null,'','#'+spots[now]);
  const tab=spots[spot], next=()=>setTurn(n=>n+1);
  const results=useTapResults(ready,turn), from=useCompanies({changed:next,wanted:ready&&tab!=='applications'});
  const needs=(results.jobs??[]).filter(job=>groupOf(job)==='needs').length;
  useEffect(()=>{
    const go=()=>{const now=spotNow();if(now){setSpot(now);keep(now);}};
    go();window.addEventListener('hashchange',go);return ()=>window.removeEventListener('hashchange',go);
  },[]);
  // A count tile leads to its own group. An empty group has nothing to scroll to.
  useEffect(()=>{if(Object.hasOwn(spots,spot)&&!tabs.some(([id])=>id===spot)) document.getElementById(spot)?.scrollIntoView();},[spot,!results.jobs]);
  if(!ready) return <><a className="primary" href="/profile/#resume">Complete Profile</a><AutoApply turn={turn} changed={next}/></>;
  const fromProfile=!!readSetup().binding && readLocal('oneTapAuto',{})?.on!==true;
  return <><div className="ot-tabs" role="group" aria-label="Apply">{tabs.map(([id,label,Icon])=><button key={id} aria-pressed={tab===id} onClick={()=>{setSpot(id);keep(id);scrollTo(0,0);}}><Icon size={17}/>{label}{id==='applications'&&!!needs&&<b aria-label={needs+' need you'}>{needs}</b>}</button>)}</div>
    {allStopped&&<p className="notice" role="status"><strong>All applying is stopped.</strong> Nothing is checked or sent. <button onClick={()=>void stopAll(false).then(next,error=>alert(error.message))}>Turn on again</button></p>}
    <div hidden={tab!=='jobs'}>
      {!!needs&&<a className="notice ot-needs" href="#needs">{needs} {needs===1?'application needs':'applications need'} you. Open</a>}
      {selection&&<SelectedJob selection={selection} from={from} dismiss={dismiss} applied={next}/>}
      <JobList from={from} applied={next} omitKey={selection?.key}/><JobLink applied={next}/>
      <AutoApply turn={turn} changed={next}/></div>
    <div hidden={tab!=='applications'}><Applications results={results}/></div>
    <div hidden={tab!=='settings'}>
      {fromProfile?<section className="ck-panel"><h2>Apply from Jobs</h2>
        <p>Uses the original resume and answers approved in Profile.</p>
        <a href="/profile/#direct">Review or change approved details</a>
        <button onClick={()=>{
          const approved=readSetup();
          if(!approved.binding || !saveSetup(readResume(),{...approved,approved:false})) {
            alert('Could not turn off Apply. Reload and try again.');return;
          }
          location.replace('/profile/');
        }}>Turn off Apply</button>
      </section>:<Setup saved={()=>setReady(setupReady())}/>}
      <StopAll changed={next}/><EmployerQuestions from={from}/><CompanySettings from={from} open={tab==='settings'}/>{tab==='settings'&&ready&&<SavedAnswers/>}<ApplyAlerts/><ReplySetup/><OtherDevices/>{!ownerSignIn&&<DeviceLink/>}
      <section className="ck-panel"><h2><Puzzle size={18}/>Lever and Workday jobs</h2><p>Choose Open form and submit manually. The desktop extension can help fill supported fields.</p><a href="/help/#extension">Extension instructions</a></section></div></>;
}

export default function OneTapPage() {
  const connected=React.useSyncExternalStore(watchDevice,oneTapKey);
  const [invite,setInvite]=useState('');
  React.useLayoutEffect(()=>{
    const open=()=>{
      const hash=location.hash;
      if(hash && !spotNow()) history.replaceState(null,'',location.pathname);
      // Invitation stays only in this component until explicit Profile approval.
      if(!connected && /^#[\w-]{16,64}$/.test(hash)) setInvite(hash.slice(1));
    };
    open();
    window.addEventListener('hashchange',open);
    return ()=>window.removeEventListener('hashchange',open);
  },[connected]);
  if(invite) return <Profile invite={invite}/>;
  if(connected && !setupReady() && readLocal('oneTapAuto',{})?.on!==true) return <Profile/>;
  return <div className="wrap ck-page ot-page"><div className="ck-title"><h1>Apply</h1></div>
    {connected ? <Workspace/> : ownerSignIn ? <><section className="ck-panel"><h2>Applying for a job?</h2>
      <p>You don’t need a GitHub account. Choose Apply on a job, check your documents and finish on the employer’s form.</p>
      <a className="primary" href="/jobs/">Browse jobs</a></section><OwnerAccess/></> : <section className="ck-panel">
      <h2>Apply on the employer’s site</h2>
      <p>Owner sign-in is unavailable on this browser. Choose <b>Open form</b> on a direct listing and submit there. You can still save your resume in Profile.</p>
      <a className="primary" href="/jobs/">Browse jobs</a>
    </section>}
  </div>;
}
