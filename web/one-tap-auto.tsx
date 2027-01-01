import React,{useEffect,useState} from 'react';
import {Infinity as Always,Pause,Play,Power} from 'lucide-react';
import {pastJobs,setupReady} from './lib/one-tap.mjs';
import {companies,autoPause,autoPreview,autoRules,autoSkip,autoStart,autoStatus,autoStop} from './lib/one-tap-boards.mjs';
import {dailyChoices} from '../cloud/match.mjs';

const split=value=>[...new Set(value.split(',').map(word=>word.trim()).filter(Boolean))];
const when=at=>new Date(at).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});

export function AutoApply({turn,changed}) {
  const [status,setStatus]=useState<any>(null); const [rules]=useState(autoRules);
  const [places,setPlaces]=useState(rules.places.join(', ')); const [skip,setSkip]=useState(rules.skip.join(', ')); const [perDay,setPerDay]=useState(rules.perDay); const [ask,setAsk]=useState(rules.ask);
  const [found,setFound]=useState<any>(null); const [all,setAll]=useState(false); const [busy,setBusy]=useState(false); const [message,setMessage]=useState('');
  const load=()=>autoStatus().then(setStatus,reason=>setMessage(reason.message));
  useEffect(()=>{void load();},[turn]);
  const now=()=>({places:split(places),skip:split(skip),perDay,ask});
  const act=async work=>{setBusy(true);setMessage('');try{await work();}catch(reason){setMessage(reason.message);}finally{setBusy(false);}};
  const edit=set=>event=>{set(event.target.value);setFound(null);};
  const drop=job=>act(async()=>{await autoSkip(job.key);const keep=rows=>rows.filter(item=>item.key!==job.key);
    if(found) setFound({...found,jobs:keep(found.jobs)});if(status?.on) setStatus({...status,next:keep(status.next)});});
  const rows=jobs=>jobs.map(job=><article key={job.key}><strong>{job.title}</strong><span>{[job.company,job.location].filter(Boolean).join(' · ')}</span>
    <div className="actions"><a href={job.read} target="_blank" rel="noopener noreferrer">Read job</a><button disabled={busy} onClick={()=>void drop(job)}>Skip this job</button></div></article>);
  const repeats=rows=>!!rows?.length&&<details className="ot-details"><summary>Skipped, already applied ({rows.length})</summary>{rows.map(job=><article key={job.key}><strong>{job.title}</strong><span>{[job.company,job.source,job.date].filter(Boolean).join(' · ')}</span>
    <div className="actions"><a href={job.read} target="_blank" rel="noopener noreferrer">Read job</a></div></article>)}</details>;
  if(!status) return <section className="ck-panel ot-auto"><h2><Always size={18}/>Auto-apply</h2><p role="status">{message||'Loading…'}</p></section>;
  if(status.on) return <section className="ck-panel ot-list ot-auto"><h2><Always size={18}/>Auto-apply <em className="ot-new">{status.paused?'Paused':'On'}</em></h2>
    {status.paused?<p>Nothing is checked or sent. Your settings and resume stay in your private service until you turn this off.</p>:<><p>{status.ask?'It fills the form for new QA jobs':'It applies to new QA jobs'} at {status.companies.length} {status.companies.length===1?'company':'companies'}, up to {status.perDay} a day. Your phone and computer can be off.</p>
    {status.ask&&<p>Nothing is submitted until you approve it under <b>Applications</b>. A filled form waits 24 hours.</p>}
    <p>{status.checked?'Last check '+when(status.checked)+'.':'The first check starts in a few seconds.'} It checks every 3 hours.</p></>}
    {!!status.failed.length&&<p role="alert">These company lists did not open at the last check: {status.failed.join(', ')}.</p>}
    <div className="actions"><button className={status.paused?'primary':''} disabled={busy} onClick={()=>void act(async()=>{setStatus(await autoPause(!status.paused));changed();})}>{status.paused?<><Play size={15}/> Resume</>:<><Pause size={15}/> Pause</>}</button>
    <button disabled={busy} onClick={()=>void act(async()=>{setStatus(await autoStop());setFound(null);changed();})}><Power size={15}/> Turn off</button></div>
    {status.ask&&<small>Turning it off also deletes forms that still wait for your approval.</small>}
    {!!status.next.length&&<details className="ot-details"><summary>Next jobs ({status.next.length})</summary>{rows(status.next)}</details>}
    {repeats(status.repeats)}
    {message&&<p role="alert">{message}</p>}</section>;
  return <section className="ck-panel ot-list ot-auto"><h2><Always size={18}/>Auto-apply <em className="ot-new">Off</em></h2>
    <p>Optional. Leave this off to apply only to jobs you tap. Turning it on also finds new matching Canadian QA jobs every 3 hours and fills their forms.</p>
    <fieldset className="ot-ask"><legend>Before it submits</legend>
      <label className="check"><input type="radio" name="ask" checked={ask} onChange={()=>setAsk(true)}/><span><b>Ask me first.</b> I check each filled form and approve it.</span></label>
      <label className="check"><input type="radio" name="ask" checked={!ask} onChange={()=>setAsk(false)}/><span><b>Submit without asking.</b> I see it after it was sent.</span></label></fieldset>
    <details className="ot-details"><summary>Options</summary>
    <label>Places (optional)<input value={places} maxLength={600} placeholder="Example: Toronto, Remote" onChange={edit(setPlaces)}/></label>
    <label>Skip job titles with these words<input value={skip} maxLength={1500} onChange={edit(setSkip)}/></label>
    <label>Most applications in a day<select value={perDay} onChange={event=>{setPerDay(Number(event.target.value));setFound(null);}}>{dailyChoices.map(value=><option key={value}>{value}</option>)}</select></label></details>
    {!found&&<button className="primary" disabled={busy||!setupReady()} onClick={()=>void act(async()=>{setAll(false);setFound(await autoPreview(now()));})}>{busy?'Checking '+companies().length+' companies…':'Set up Auto-apply'}</button>}
    {found&&<><h3>{found.jobs.length} {found.jobs.length===1?'job matches':'jobs match'} now</h3>{rows(all?found.jobs:found.jobs.slice(0,3))}{!all&&found.jobs.length>3&&<button onClick={()=>setAll(true)}>Show all {found.jobs.length} jobs</button>}{repeats(found.repeats)}
      {!pastJobs().length&&<p role="alert">Your list of earlier applications is empty. If you applied with another tool, import that list first under <a href="#applied">Applications</a>. Auto-apply skips those jobs.</p>}
      {!!found.failed.length&&<p>These company lists did not open: {found.failed.join(', ')}.</p>}
      <p>{ask?<><b>Start auto-apply</b> fills the forms for these jobs and for new matches, up to {perDay} a day and 2 a week for each company. The employer’s form receives your resume while it is filled. Nothing is submitted until you approve it.</>
        :<><b>Start auto-apply</b> submits real applications for these jobs and for new matches, up to {perDay} a day and 2 a week for each company. It does not ask you before each one, and a sent application cannot be taken back.</>} It uses your original resume. Your resume and answers stay in your private Cloudflare service until you turn this off.</p>
      <div className="actions"><button className="primary" disabled={busy} onClick={()=>void act(async()=>{setStatus(await autoStart(now()));setFound(null);changed();})}><Always size={15}/> Start auto-apply</button><button disabled={busy} onClick={()=>setFound(null)}>Not now</button></div></>}
    {message&&<p role="alert">{message}</p>}</section>;
}
