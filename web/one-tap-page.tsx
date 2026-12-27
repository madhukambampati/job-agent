import React,{useEffect,useState} from 'react';
import {CheckCircle2,FileText,Laptop,ListChecks,Smartphone,UserRound,Zap} from 'lucide-react';
import {saveLocal} from './lib/local.mjs';
import {active,apply,applyTarget,cancel,deviceLink,finished,groupOf,laptopSeen,linkJob,listingFor,oneTapKey,pair,readResume,readSetup,refresh,resumeFile,saveAnswers,setupReady,states} from './lib/one-tap.mjs';
import {Companies} from './one-tap-companies';
import {AutoApply} from './one-tap-auto';
import {ApplyTiles} from './one-tap-overview';
import {AlreadyApplied} from './one-tap-history';
import {syncAuto} from './lib/one-tap-boards.mjs';
import './dashboard.css';
import './one-tap.css';

const contact=[['givenName','First name','given-name'],['familyName','Last name','family-name'],['email','Email','email'],['tel','Phone','tel'],
  ['city','City','address-level2'],['province','Province','address-level1'],['country','Country','country-name'],
  ['linkedin','LinkedIn URL','url'],['github','GitHub URL','url'],['portfolio','Portfolio URL','url']];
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
const spots=['applied','progress','needs','failed'];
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
      await apply(listingFor(record),record.again); void syncAuto().catch(()=>{}); done();
    } catch(reason) {setError(reason.message);setBusy(false);}
  }
  if(record.questions.some(item=>item.type==='file')) return <p>This employer needs another file, such as a cover letter. Open the form and apply there.</p>;
  return <form onSubmit={send} className="ot-questions">
    {record.questions.map((item,i)=>item.type==='many' ? <fieldset key={i}><legend>{item.question}</legend>{item.options.map(option=>
        <label className="check" key={option}><input type="checkbox" checked={(values[i]??[]).includes(option)} onChange={e=>{const now=values[i]??[];setValues({...values,[i]:e.target.checked?[...now,option]:now.filter(x=>x!==option)});}}/>{option}</label>)}</fieldset>
      : <label key={i}>{item.question}{item.options ? <select value={values[i]??''} onChange={e=>setValues({...values,[i]:e.target.value})}><option value="">Choose</option>{item.options.map(option=><option key={option}>{option}</option>)}</select>
        : item.type==='long' ? <textarea rows={4} maxLength={5000} value={values[i]??''} onChange={e=>setValues({...values,[i]:e.target.value})}/>
        : <input maxLength={2000} value={values[i]??''} onChange={e=>setValues({...values,[i]:e.target.value})}/>}</label>)}
    <p>Your answers are saved here and reused when another employer asks the same question.</p>
    {error&&<p role="alert">{error}</p>}
    <button className="primary" disabled={busy}><Zap size={15}/> Save and apply</button>
  </form>;
}

function LaptopStatus({waiting}) {
  const [now]=useState(Date.now), minutes=Math.max(0,Math.round((Math.max(now,Date.now())-laptopSeen)/60_000));
  return <details className="ot-details ot-laptop" open={waiting&&!laptopSeen}><summary><Laptop size={16}/> Laptop for Lever and Workday: {!laptopSeen?'not connected':minutes<4?'on':'last seen '+new Date(laptopSeen).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</summary>
    <p>Lever and Workday jobs run in Chrome on your laptop. They wait in this list until Chrome is open there.</p>
    <ol><li>On the laptop, install or update the <a href="/apply/">AspirantsForYou extension</a>.</li><li>Click the extension, open <b>Profile, origins and queue</b> and find <b>Laptop queue</b>.</li><li>Under <b>Another device</b> below, tap <b>Create link</b>. Paste that link in the extension and allow access when Chrome asks.</li></ol></details>;
}

function Applications({turn}) {
  const [url,setUrl]=useState(''); const [canada,setCanada]=useState(false); const [sending,setSending]=useState(false);
  const [jobs,setJobs]=useState<any[]|null>(null); const [error,setError]=useState(''); const [tick,setTick]=useState(0);
  useEffect(()=>{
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
  },[tick,turn]);
  const again=()=>setTick(n=>n+1);
  const [spot]=useState(()=>location.hash.slice(1));
  useEffect(()=>{if(jobs&&spots.includes(spot)) document.getElementById(spot)?.scrollIntoView();},[!jobs]);
  const act=work=>work().then(again,reason=>setError(reason.message));
  if(!jobs) return <section className="ck-panel"><h2><ListChecks size={18}/>One-tap applications</h2><p role="status">{error||'Loading…'}</p></section>;
  const groups=[['Needs you','needs'],['In progress','progress'],['Failed','failed'],['Submitted','submitted']].map(([title,id])=>[title,id,jobs.filter(job=>groupOf(job)===(id==='submitted'?'applied':id))] as const);
  return <><ApplyTiles jobs={jobs}/><section className="ck-panel ot-list"><h2><ListChecks size={18}/>One-tap applications</h2>
    {error&&<p role="alert">{error}</p>}
    <form className="ot-link" onSubmit={async event=>{event.preventDefault();setSending(true);setError('');
      try{await apply(linkJob(url,canada));setUrl('');again();}catch(reason){setError(reason.message);}finally{setSending(false);}}}>
      <label>Found a job somewhere else? Paste its Greenhouse, Ashby, Lever or Workday link<input type="url" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://jobs.ashbyhq.com/…"/></label>
      <label className="check"><input type="checkbox" checked={canada} onChange={e=>setCanada(e.target.checked)}/>This job is in Canada</label>
      <button className="primary" disabled={sending||!url.trim()}><Zap size={15}/> 1-tap Apply</button></form>
    <LaptopStatus waiting={jobs.some(job=>job.laptop&&job.state==='queued')}/>
    {!jobs.length&&<p>Nothing yet. Open <a href="/jobs/canada/">Jobs</a> and tap <b>1-tap Apply</b>.</p>}
    {groups.map(([title,id,rows])=>!!rows.length&&<div key={id} id={id}><h3>{title} ({rows.length})</h3>{rows.map(job=><article key={job.id} data-state={job.state}>
      <strong>{job.title}</strong><span>{job.company} · {job.laptop&&job.state==='queued'?'Waiting for your laptop':states[job.state]}{job.auto?' · Auto-apply':''} · {new Date(job.updated).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</span>
      {note(job)&&<p>{note(job)}</p>}
      {job.state==='questions'&&<Questions record={job} done={again}/>}
      <div className="actions">
        {!active(job.state)&&job.state!=='submitted'&&<a href={applyTarget(job.url)?.url} target="_blank" rel="noopener noreferrer">Open form</a>}
        {job.laptop&&byHand.includes(job.state)&&<button onClick={()=>void act(()=>finished(job))}>I submitted it</button>}
        {(retry.includes(job.state)||job.laptop&&job.state==='opened')&&<button onClick={()=>void act(()=>apply(listingFor(job),job.again))}>Try again</button>}
        {job.state==='repeat'&&<button onClick={()=>void act(()=>apply(listingFor(job),true))}>Apply anyway</button>}
        {job.state==='queued'&&<button onClick={()=>void act(()=>cancel(job.id))}>Cancel</button>}
        {!active(job.state)&&<button onClick={()=>void act(()=>cancel(job.id))}>Remove from list</button>}
      </div></article>)}</div>)}
  </section><AlreadyApplied changed={again}/></>;
}

function Setup({saved:finished}) {
  const saved=()=>{finished();if(setupReady()) syncAuto().catch(reason=>setMessage('Saved here. Auto-apply was not updated. '+reason.message));};
  const [setup]=useState(readSetup); const [person,setPerson]=useState<Record<string,string>>(setup.person); const [facts,setFacts]=useState<Record<string,any>>(setup.facts);
  const [resume,setResume]=useState(readResume); const [approved,setApproved]=useState(setup.approved); const [message,setMessage]=useState('');
  const tick=(key,value,text)=><label className="check"><input type="checkbox" checked={facts[key]===value} onChange={e=>setFacts({...facts,[key]:e.target.checked?value:undefined})}/>{text}</label>;
  return <form className="ck-panel ot-setup" onSubmit={event=>{
    event.preventDefault();
    if(!resume){setMessage('Add your resume file.');return;}
    if(!saveLocal('oneTapResume',resume)||!saveLocal('oneTap',{...readSetup(),person,facts,approved})){setMessage('This browser has no space left. Use a smaller resume file.');return;}
    if(!approved){setMessage('Saved. Tick the last box to turn on 1-tap Apply.');saved();return;}
    setMessage(setupReady()?'Saved. 1-tap Apply is on.':'Check your name, email, phone and links.');saved();
  }}>
    <h2><UserRound size={18}/>One-time setup</h2>
    <label className="ot-file"><FileText size={16}/>{resume?'Resume: '+resume.name:'Add resume (PDF or DOCX, under 1 MB)'}<input type="file" accept=".pdf,.docx" onChange={async event=>{
      const file=event.target.files?.[0]; if(!file) return;
      try{setResume(await resumeFile(file));setMessage('');}catch(reason){setMessage(reason.message);}
    }}/></label>
    <p>Employers get this exact file.</p>
    <div className="ot-fields">{contact.map(([key,label,complete],i)=><label key={key}>{label}<input required={i<4} type={key==='email'?'email':key==='tel'?'tel':'text'} autoComplete={complete} maxLength={240} value={person[key]??''} onChange={e=>setPerson({...person,[key]:e.target.value})}/></label>)}</div>
    <h3>Common questions</h3>
    <p>Tick only what is true. If you leave one blank, the app asks you for that job.</p>
    {tick('workCanada','Yes','I am legally authorized to work in Canada')}
    {tick('sponsorship','No','I do not need visa sponsorship in Canada, now or in the future')}
    {tick('livesCanada','Yes','I live in Canada')}
    {tick('adult','Yes','I am 18 or older')}
    {tick('workedBefore','No','I have never worked for the employers I apply to')}
    {tick('consent',true,'Accept required privacy notices and “my answers are accurate” statements for me')}
    <div className="ot-fields"><label>Salary expectation<input maxLength={240} placeholder="Example: 95000 CAD" value={facts.salary??''} onChange={e=>setFacts({...facts,salary:e.target.value})}/></label>
      <label>When can you start?<input maxLength={240} placeholder="Example: 2 weeks notice" value={facts.start??''} onChange={e=>setFacts({...facts,start:e.target.value})}/></label>
      <label>How did you hear about jobs?<input maxLength={240} placeholder="Example: Job board" value={facts.source??''} onChange={e=>setFacts({...facts,source:e.target.value})}/></label></div>
    <label className="check ot-approve"><input type="checkbox" checked={approved} onChange={e=>setApproved(e.target.checked)}/><span>When I tap <b>1-tap Apply</b>, fill the employer’s form and press Submit for me. My resume and answers go through my private Cloudflare service for that job and are deleted from it after the attempt. Lever and Workday jobs wait there for my laptop, for up to 14 days.</span></label>
    <button className="primary">Save</button><p role="status">{message}</p>
  </form>;
}

export default function OneTapPage() {
  const [connected,setConnected]=useState(()=>Boolean(oneTapKey())); const [error,setError]=useState(''); const [ready,setReady]=useState(setupReady);
  const [code,setCode]=useState(()=>spots.includes(location.hash.slice(1))?'':location.hash.slice(1)); const [busy,setBusy]=useState(false); const [link,setLink]=useState(''); const [turn,setTurn]=useState(0); const [list,setList]=useState(0);
  useEffect(()=>{if(location.hash) history.replaceState(null,'',location.pathname);},[]);
  async function connect(event) {
    event.preventDefault();setBusy(true);setError('');
    try{await pair(code.trim());setConnected(true);}catch(reason){setError(reason.message);}finally{setBusy(false);}
  }
  return <div className="wrap ck-page ot-page"><div className="ck-title"><h1>1-tap Apply</h1></div>
    {!connected ? <form className="ck-panel" onSubmit={connect}><h2><Smartphone size={18}/>Connect this device</h2>
      <p>This is a private tool for the site owner. Open the private link on this device, then tap Connect.</p>
      <label>Private code<input value={code} autoComplete="off" onChange={e=>setCode(e.target.value)}/></label>
      <button className="primary" disabled={busy||!code.trim()}>Connect</button>{error&&<p role="alert">{error}</p>}</form>
    : <>{ready&&<p className="notice"><CheckCircle2 size={16}/> 1-tap Apply is on. Open <a href="/jobs/canada/">Jobs</a>, tap <b>1-tap Apply</b>, and you can close the site.</p>}
      {ready ? <><AutoApply key={list} turn={turn} changed={()=>{setTurn(n=>n+1);setList(n=>n+1);}}/><Applications turn={turn}/><Companies key={'c'+list} applied={()=>setTurn(n=>n+1)} changed={()=>setTurn(n=>n+1)}/><details className="ot-details"><summary>Resume and answers</summary><Setup saved={()=>setReady(setupReady())}/></details></> : <Setup saved={()=>setReady(setupReady())}/>}
      <section className="ck-panel"><h2><Smartphone size={18}/>Another device</h2><p>Create a link and open it on your other device within 10 minutes. It works once. Keep it private.</p>
        <button onClick={()=>deviceLink().then(setLink,reason=>setError(reason.message))}>Create link</button>{link&&<p><input readOnly aria-label="Device link" value={link} onFocus={e=>e.target.select()}/></p>}{error&&<p role="alert">{error}</p>}</section></>}
  </div>;
}
