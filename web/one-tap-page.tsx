import React,{useEffect,useState} from 'react';
import {FileText,Link2,ListChecks,Puzzle,Settings2,Smartphone,UserRound,Zap} from 'lucide-react';
import {saveLocal} from './lib/local.mjs';
import {active,apply,applyTarget,cancel,deviceLink,finished,groupOf,linkJob,listingFor,oneTapKey,pair,readResume,readSetup,refresh,resumeFile,saveAnswers,setupReady,states} from './lib/one-tap.mjs';
import {readApplicationPreferences} from './lib/job-preferences.mjs';
import {cloudNote} from './one-tap-button';
import {CompanySettings,JobList,useCompanies} from './one-tap-companies';
import {AutoApply} from './one-tap-auto';
import {ApplyTiles} from './one-tap-overview';
import {AlreadyApplied} from './one-tap-history';
import {syncAuto} from './lib/one-tap-boards.mjs';
import './dashboard.css';
import './one-tap.css';

const contact=[['givenName','First name','given-name'],['familyName','Last name','family-name'],['email','Email','email'],['tel','Phone','tel'],
  ['city','City','address-level2'],['province','Province','address-level1'],['country','Country','country-name'],
  ['linkedin','LinkedIn URL (optional)','url'],['github','GitHub URL (optional)','url'],['portfolio','Portfolio URL (optional)','url']];
const help={
  captcha:'The employer site showed a human check. Open the form and finish it yourself.',
  code:'The employer emailed you a code. Open the form and apply there.',
  login:'This employer needs a sign-in. Open the form and apply there.',
  manual:'This form asks about automated applications, or has a question the app could not read. Open the form and apply yourself.',
  attachment:'The resume did not upload. Try again, or open the form.',
  closed:'The job page is gone. It may be filled.',
  unavailable:'The form did not open. Nothing was submitted. Try again, or open the form.',
  changed:'The form changed while filling. Nothing was submitted. Open the form.',
  invalid:'The employer form did not accept a value. Open the form and check it.',
  refused:'The employer site blocked this application as possible spam. Open the form if you still want to apply.',
  repeat:'This company has a job with the same title in your Already applied list. Nothing was submitted.',
  unconfirmed:'Submit was pressed but no confirmation page appeared. Check your email before you apply again.',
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
const spots={jobs:'jobs',companies:'jobs',applications:'applications',applied:'applications',progress:'applications',needs:'applications',failed:'applications',settings:'settings'};
const spotNow=()=>{const spot=location.hash.slice(1);return Object.hasOwn(spots,spot)?spot:'';};
const byHand=['opened','captcha','code','login','manual','changed','invalid','unconfirmed'];
const retry=['attachment','unavailable','expired'];
const note=job=>job.laptop?onLaptop[job.state]??help[job.state]:help[job.state];

function Questions({record,done}) {
  const [values,setValues]=useState<Record<number,any>>({});
  const [error,setError]=useState(''); const [busy,setBusy]=useState(false);
  async function send(event) {
    event.preventDefault();
    const entries=record.questions.map((item,i)=>({question:item.question,answer:values[i]}));
    if(entries.some(item=>!(Array.isArray(item.answer)?item.answer.length:item.answer?.trim()))) {setError('Answer every question.');return;}
    setBusy(true);setError('');
    try {
      if(!saveAnswers(entries)) throw new Error('Could not save on this device.');
      await apply(listingFor(record),record.again,entries); void syncAuto().catch(()=>{}); done();
    } catch(reason) {setError(reason.message);setBusy(false);}
  }
  if(record.questions.some(item=>item.type==='file')) return <p>This employer needs another file, such as a cover letter. Open the form and apply there.</p>;
  return <form onSubmit={send} className="ot-questions">
    {record.questions.some(item=>/\b(?:salary|pay|compensation)\b/i.test(item.question)) && readSetup().facts.salary &&
      <p>Your saved expectation is <b>{readSetup().facts.salary}</b>. Check the employer’s range before answering. This answer will not change your saved amount.</p>}
    {record.questions.map((item,i)=>item.type==='many' ? <fieldset key={i}><legend>{item.question}</legend>{item.options.map(option=>
        <label className="check" key={option}><input type="checkbox" checked={(values[i]??[]).includes(option)} onChange={e=>{const now=values[i]??[];setValues({...values,[i]:e.target.checked?[...now,option]:now.filter(x=>x!==option)});}}/>{option}</label>)}</fieldset>
      : <label key={i}>{item.question}{item.options ? <select value={values[i]??''} onChange={e=>setValues({...values,[i]:e.target.value})}><option value="">Choose</option>{item.options.map(option=><option key={option}>{option}</option>)}</select>
        : item.type==='long' ? <textarea rows={4} maxLength={5000} value={values[i]??''} onChange={e=>setValues({...values,[i]:e.target.value})}/>
        : <input maxLength={2000} value={values[i]??''} onChange={e=>setValues({...values,[i]:e.target.value})}/>}</label>)}
    <p>Review all answers before sending. Personal declarations and exceptions to your saved preferences apply only to this job. Other exact answers are saved on this device for reuse.</p>
    {error&&<p role="alert">{error}</p>}
    <button className="primary" disabled={busy}><Zap size={15}/> Save and apply</button>
  </form>;
}

// Results refresh while a job is running and when the owner returns to the page.
function useResults(on,turn) {
  const [jobs,setJobs]=useState<any[]|null>(null); const [error,setError]=useState(''); const [tick,setTick]=useState(0);
  useEffect(()=>{
    if(!on) return;
    let live=true,timer;
    const load=async()=>{
      try {
        const next=await refresh(); if(!live) return; setJobs(next);setError('');
        if(next.some(job=>active(job.state)) && document.visibilityState==='visible') timer=setTimeout(load,4000);
      } catch(reason) {if(live) setError(reason.message);}
    };
    void load();
    const wake=()=>{if(document.visibilityState==='visible'){clearTimeout(timer);void load();}};
    document.addEventListener('visibilitychange',wake);
    return ()=>{live=false;clearTimeout(timer);document.removeEventListener('visibilitychange',wake);};
  },[on,tick,turn]);
  return {jobs,error,setError,again:()=>setTick(n=>n+1)};
}

function JobLink({applied}) {
  const [url,setUrl]=useState(''); const [canada,setCanada]=useState(false); const [sending,setSending]=useState(false); const [message,setMessage]=useState('');
  return <section className="ck-panel"><h2><Link2 size={18}/>Have a job link?</h2>
    <p>{cloudNote}</p>
    <form className="ot-link" onSubmit={async event=>{event.preventDefault();setSending(true);setMessage('');
      try{await apply(linkJob(url,canada));setUrl('');setMessage('Applying. The result appears in Applications.');applied();}catch(reason){setMessage(reason.message);}finally{setSending(false);}}}>
      <label>Paste its Greenhouse or Ashby link<input type="url" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://jobs.ashbyhq.com/…"/></label>
      <label className="check"><input type="checkbox" checked={canada} onChange={e=>setCanada(e.target.checked)}/>This job is in Canada</label>
      <button className="primary" disabled={sending||!url.trim()}><Zap size={15}/> 1-tap Apply</button></form>
    <p role="status">{message}</p></section>;
}

function Applications({results}) {
  const {jobs,error,setError,again}=results;
  const act=work=>work().then(again,reason=>setError(reason.message));
  if(!jobs) return <section className="ck-panel"><h2><ListChecks size={18}/>Applications</h2><p role="status">{error||'Loading…'}</p></section>;
  const groups=[['Needs you','needs'],['In progress','progress'],['Failed','failed'],['Submitted','submitted']].map(([title,id])=>[title,id,jobs.filter(job=>groupOf(job)===(id==='submitted'?'applied':id))] as const);
  return <><ApplyTiles jobs={jobs}/><section className="ck-panel ot-list"><h2><ListChecks size={18}/>Applications</h2>
    {error&&<p role="alert">{error}</p>}
    {!jobs.length&&<p>Nothing yet. Open <a href="#jobs">Jobs</a> and tap <b>1-tap Apply</b>.</p>}
    {groups.map(([title,id,rows])=>!!rows.length&&<div key={id} id={id}><h3>{title} ({rows.length})</h3>{rows.map(job=><article key={job.id} data-state={job.state}>
      <strong>{job.title}</strong><span>{job.company} · {job.laptop&&job.state==='queued'?'Waiting for your laptop':states[job.state]}{job.auto?' · Auto-apply':''} · {new Date(job.updated).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</span>
      {note(job)&&<p>{note(job)}</p>}
      {job.state==='questions'&&<Questions record={job} done={again}/>}
      <div className="actions">
        {!active(job.state)&&job.state!=='submitted'&&<a href={applyTarget(job.url)?.url} target="_blank" rel="noopener noreferrer">Open form</a>}
        {job.laptop&&byHand.includes(job.state)&&<button onClick={()=>void act(()=>finished(job))}>I submitted it</button>}
        {!job.laptop&&retry.includes(job.state)&&<button onClick={()=>void act(()=>apply(listingFor(job),job.again))}>Try again</button>}
        {job.state==='repeat'&&<button onClick={()=>void act(()=>apply(listingFor(job),true))}>Apply anyway</button>}
        {job.state==='queued'&&<button onClick={()=>void act(()=>cancel(job.id))}>Cancel</button>}
        {!active(job.state)&&<button onClick={()=>void act(()=>cancel(job.id))}>Remove from list</button>}
      </div></article>)}</div>)}
  </section><AlreadyApplied changed={again}/></>;
}

function Setup({saved:finished}) {
  const saved=()=>{finished();if(setupReady()) syncAuto().catch(reason=>setMessage('Saved here. Auto-apply was not updated. '+reason.message));};
  const [started]=useState(setupReady); const [setup]=useState(readSetup); const [person,setPerson]=useState<Record<string,string>>(setup.person);
  const [profile]=useState(readApplicationPreferences);
  // Only suggest values for an unsaved setup. A search floor or a profile
  // note about immigration never grants permission to answer a declaration.
  const [facts,setFacts]=useState<Record<string,any>>(()=>started?setup.facts:{salary:profile.salary,start:profile.notice,...setup.facts});
  const [resume,setResume]=useState(readResume); const [approved,setApproved]=useState(setup.approved); const [message,setMessage]=useState('');
  const tick=(key,value,text)=><label className="check"><input type="checkbox" checked={facts[key]===value} onChange={e=>setFacts({...facts,[key]:e.target.checked?value:undefined})}/>{text}</label>;
  return <form className="ck-panel ot-setup" onSubmit={event=>{
    event.preventDefault();
    if(!resume){setMessage('Add your resume file.');return;}
    if(!saveLocal('oneTapResume',resume)||!saveLocal('oneTap',{...readSetup(),person,facts,approved})){setMessage('This browser has no space left. Use a smaller resume file.');return;}
    if(!approved){setMessage('Saved. Tick the last box to turn on 1-tap Apply.');saved();return;}
    setMessage(setupReady()?'Saved. 1-tap Apply is on.':'Check your name, email, phone and links.');saved();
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
    {tick('workCanada','Yes','I am legally authorized to work in Canada')}
    {tick('sponsorship','No','I do not need visa sponsorship in Canada, now or in the future')}
    {tick('livesCanada','Yes','I live in Canada')}
    {tick('adult','Yes','I am 18 or older')}
    {tick('workedBefore','No','I have never worked for the employers I apply to')}
    {tick('consent',true,'Accept required privacy notices and “my answers are accurate” statements for me')}
    {(profile.salary||profile.notice)&&<p>Profile · {[profile.salary,profile.notice].filter(Boolean).join(' · ')}. Check your answers before saving.</p>}
    <div className="ot-fields"><label>Salary expectation<input maxLength={240} placeholder="Example: 95000 CAD" value={facts.salary??''} onChange={e=>setFacts({...facts,salary:e.target.value})}/></label>
      <label>When can you start?<input maxLength={240} placeholder="Example: 2 weeks notice" value={facts.start??''} onChange={e=>setFacts({...facts,start:e.target.value})}/></label>
      <label>How did you hear about jobs?<input maxLength={240} placeholder="Example: Job board" value={facts.source??''} onChange={e=>setFacts({...facts,source:e.target.value})}/></label></div>
    <label className="check ot-approve"><input type="checkbox" checked={approved} onChange={e=>setApproved(e.target.checked)}/><span>When I tap <b>1-tap Apply</b>, fill the employer’s form and press Submit for me. My resume and answers go through my private Cloudflare service for that job and are deleted from it after the attempt.</span></label>
    <button className="primary">Save</button><p role="status">{message}</p>
  </form>;
}

function DeviceLink() {
  const [link,setLink]=useState(''); const [error,setError]=useState('');
  return <section className="ck-panel"><h2><Smartphone size={18}/>Another device</h2><p>Create a link and open it on your other device within 10 minutes. It works once. Keep it private.</p>
    <button onClick={()=>deviceLink().then(setLink,reason=>setError(reason.message))}>Create link</button>{link&&<p><input readOnly aria-label="Device link" value={link} onFocus={e=>e.target.select()}/></p>}{error&&<p role="alert">{error}</p>}</section>;
}

function Workspace() {
  const [spot,setSpot]=useState(()=>spotNow()||'jobs'); const [turn,setTurn]=useState(0); const [ready,setReady]=useState(setupReady);
  // The address keeps the tab, so a reload opens the same one.
  const keep=now=>history.replaceState(null,'','#'+spots[now]);
  const tab=spots[spot], next=()=>setTurn(n=>n+1);
  const results=useResults(ready,turn), from=useCompanies({changed:next,wanted:ready&&tab!=='applications'});
  const needs=(results.jobs??[]).filter(job=>groupOf(job)==='needs').length;
  useEffect(()=>{
    const go=()=>{const now=spotNow();if(now){setSpot(now);keep(now);}};
    go();window.addEventListener('hashchange',go);return ()=>window.removeEventListener('hashchange',go);
  },[]);
  // A count tile leads to its own group. An empty group has nothing to scroll to.
  useEffect(()=>{if(Object.hasOwn(spots,spot)&&!tabs.some(([id])=>id===spot)) document.getElementById(spot)?.scrollIntoView();},[spot,!results.jobs]);
  if(!ready) return <Setup saved={()=>setReady(setupReady())}/>;
  return <><div className="ot-tabs" role="group" aria-label="1-tap Apply">{tabs.map(([id,label,Icon])=><button key={id} aria-pressed={tab===id} onClick={()=>{setSpot(id);keep(id);scrollTo(0,0);}}><Icon size={17}/>{label}{id==='applications'&&!!needs&&<b aria-label={needs+' need you'}>{needs}</b>}</button>)}</div>
    <div hidden={tab!=='jobs'}>
      {!!needs&&<a className="notice ot-needs" href="#needs">{needs} {needs===1?'application needs':'applications need'} you. Open</a>}
      <AutoApply turn={turn} changed={next}/><JobList from={from} applied={next}/><JobLink applied={next}/></div>
    <div hidden={tab!=='applications'}><Applications results={results}/></div>
    <div hidden={tab!=='settings'}><Setup saved={()=>setReady(setupReady())}/><CompanySettings from={from}/><DeviceLink/>
      <section className="ck-panel"><h2><Puzzle size={18}/>Lever and Workday jobs</h2><p>Choose Open form and submit manually. The desktop extension can help fill supported fields.</p><a href="/help/#extension">Extension instructions</a></section></div></>;
}

export default function OneTapPage() {
  const [connected,setConnected]=useState(()=>Boolean(oneTapKey())); const [error,setError]=useState('');
  const [code,setCode]=useState(()=>spotNow()?'':location.hash.slice(1)); const [busy,setBusy]=useState(false);
  // The private code leaves the address bar at once.
  useEffect(()=>{if(location.hash&&!spotNow()) history.replaceState(null,'',location.pathname);},[]);
  async function connect(event) {
    event.preventDefault();setBusy(true);setError('');
    try{await pair(code.trim());setConnected(true);}catch(reason){setError(reason.message);}finally{setBusy(false);}
  }
  return <div className="wrap ck-page ot-page"><div className="ck-title"><h1>1-tap Apply</h1></div>
    {connected ? <Workspace/> : <form className="ck-panel" onSubmit={connect}><h2><Smartphone size={18}/>Connect this device</h2>
      <p>This is a private tool for the site owner. Open the private link on this device, then tap Connect.</p>
      <label>Private code<input value={code} autoComplete="off" onChange={e=>setCode(e.target.value)}/></label>
      <button className="primary" disabled={busy||!code.trim()}>Connect</button>{error&&<p role="alert">{error}</p>}</form>}
  </div>;
}
