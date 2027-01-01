import React,{useEffect,useState} from 'react';
import {Infinity as Always,Pause,Play,Power} from 'lucide-react';
import {pastJobs,setupReady} from './lib/one-tap.mjs';
import {companies,autoPause,autoPreview,autoRules,autoSkip,autoStart,autoStatus,autoStop} from './lib/one-tap-boards.mjs';
import {companyChoices,companyDefault,dailyChoices,matchChoices,modeChoices,typeChoices} from '../cloud/match.mjs';
import {employmentLabel} from './lib/employment.mjs';

const split=value=>[...new Set(value.split(',').map(word=>word.trim()).filter(Boolean))];
const when=at=>new Date(at).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});

const modeNames={remote:'Remote',hybrid:'Hybrid',onsite:'On-site'};
const money=value=>new Intl.NumberFormat('en-CA',{maximumFractionDigits:0}).format(value);
const pay=salary=>salary?salary.currency+' '+money(salary.min)+(salary.max>salary.min?'–'+money(salary.max):'')+' a '+salary.interval:'';
const plural=(count,one,many=one+'s')=>count+' '+(count===1?one:many);
// Why a check left jobs out. Zero counts are not shown.
const left=run=>[[run.repeats,'already applied'],[run.held,'at a company you are talking to'],[run.company,'at a company you applied to recently'],[run.low,'below your lowest match'],[run.pay,'below your lowest pay'],
  [run.mode,'another work mode'],[run.type,'another type of job'],[run.place,'other places'],[run.old,'older than 120 days']].filter(([count])=>count>0).map(([count,text])=>count+' '+text).join(', ');
function summary(rules) {
  return [rules.titles?.length?rules.titles.join(', '):'QA and test jobs',rules.places?.length?rules.places.join(', '):'Canada',...(rules.modes??[]).map(mode=>modeNames[mode]),
    ...(rules.types??[]).map(type=>employmentLabel(type)),rules.minPay?'CAD '+money(rules.minPay)+' a year or more':'',rules.minMatch?rules.minMatch+'% match or more':''].filter(Boolean).join(' · ');
}

export function AutoApply({turn,changed}) {
  const [status,setStatus]=useState<any>(null); const [rules]=useState(autoRules);
  const [places,setPlaces]=useState(rules.places.join(', ')); const [skip,setSkip]=useState(rules.skip.join(', ')); const [perDay,setPerDay]=useState(rules.perDay); const [ask,setAsk]=useState(rules.ask);
  const [titles,setTitles]=useState(rules.titles.join(', ')); const [modes,setModes]=useState<string[]>(rules.modes); const [types,setTypes]=useState<string[]>(rules.types);
  const [minPay,setMinPay]=useState(rules.minPay?String(rules.minPay):''); const [minMatch,setMinMatch]=useState(rules.minMatch);
  const [companyDays,setCompanyDays]=useState(rules.companyDays);
  const [found,setFound]=useState<any>(null); const [all,setAll]=useState(false); const [busy,setBusy]=useState(false); const [message,setMessage]=useState('');
  const load=()=>autoStatus().then(setStatus,reason=>setMessage(reason.message));
  useEffect(()=>{void load();},[turn]);
  const now=()=>({places:split(places),skip:split(skip),perDay,ask,titles:split(titles),modes,types,minPay:Number(minPay.replace(/[\s,$]/g,''))||0,minMatch,companyDays});
  const pick=(list,set)=>value=>{set(list.includes(value)?list.filter(item=>item!==value):[...list,value]);setFound(null);};
  const act=async work=>{setBusy(true);setMessage('');try{await work();}catch(reason){setMessage(reason.message);}finally{setBusy(false);}};
  const edit=set=>event=>{set(event.target.value);setFound(null);};
  const drop=job=>act(async()=>{await autoSkip(job.key);const keep=rows=>rows.filter(item=>item.key!==job.key);
    if(found) setFound({...found,jobs:keep(found.jobs)});if(status?.on) setStatus({...status,next:keep(status.next)});});
  const rows=jobs=>jobs.map(job=><article key={job.key}><strong>{job.title}</strong><span>{[job.company,job.location,job.match!=null?job.match+'% match':'',pay(job.salary)].filter(Boolean).join(' · ')}</span>
    <div className="actions"><a href={job.read} target="_blank" rel="noopener noreferrer">Read job</a><button disabled={busy} onClick={()=>void drop(job)}>Skip this job</button></div></article>);
  const repeats=rows=>!!rows?.length&&<details className="ot-details"><summary>Skipped, already applied ({rows.length})</summary>{rows.map(job=><article key={job.key}><strong>{job.title}</strong><span>{[job.company,job.source,job.date].filter(Boolean).join(' · ')}</span>
    <div className="actions"><a href={job.read} target="_blank" rel="noopener noreferrer">Read job</a></div></article>)}</details>;
  if(!status) return <section className="ck-panel ot-auto"><h2><Always size={18}/>Auto-apply</h2><p role="status">{message||'Loading…'}</p></section>;
  if(status.on) return <section className="ck-panel ot-list ot-auto"><h2><Always size={18}/>Auto-apply <em className="ot-new">{status.paused?'Paused':'On'}</em></h2>
    {status.paused?<p>Nothing is checked or sent. Your settings and resume stay in your private service until you turn this off.</p>:<><p>{status.ask?'It fills the form for new matching jobs':'It applies to new matching jobs'} at {status.companies.length} {status.companies.length===1?'company':'companies'}, up to {status.perDay} a day. Your phone and computer can be off.</p>
    {status.ask&&<p>Nothing is submitted until you approve it under <b>Applications</b>. A filled form waits 24 hours.</p>}
    <p className="ot-rules">{summary(status)}</p>
    <p>{status.checked?'Last check '+when(status.checked)+'.':'The first check starts in a few seconds.'} It checks every 3 hours.</p></>}
    {!!status.failed.length&&<p role="alert">These company lists did not open at the last check: {status.failed.join(', ')}.</p>}
    <div className="actions"><button className={status.paused?'primary':''} disabled={busy} onClick={()=>void act(async()=>{setStatus(await autoPause(!status.paused));changed();})}>{status.paused?<><Play size={15}/> Resume</>:<><Pause size={15}/> Pause</>}</button>
    <button disabled={busy} onClick={()=>void act(async()=>{setStatus(await autoStop());setFound(null);changed();})}><Power size={15}/> Turn off</button></div>
    {status.ask&&<small>Turning it off also deletes forms that still wait for your approval.</small>}
    {status.week?.started>0&&<p><b>Last 7 days:</b> {plural(status.week.started,'application')} started, {status.week.confirmed} confirmed by the employer, {status.week.waiting} waiting{status.week.unconfirmed?', '+status.week.unconfirmed+' not confirmed':''}.</p>}
    {!!status.held?.length&&<p>Left out while you are talking to them: {status.held.join(', ')}.</p>}
    {!!status.waiting?.length&&<p>You applied here in the last {status.companyDays??30} days, so these wait: {status.waiting.join(', ')}.</p>}
    {!!status.next.length&&<details className="ot-details"><summary>Next jobs ({status.next.length})</summary>{rows(status.next)}</details>}
    {repeats(status.repeats)}
    {!!status.runs?.length&&<details className="ot-details"><summary>Recent checks</summary>{status.runs.map(run=><article key={run.at}><strong>{when(run.at)}</strong><span>{plural(run.found,'match','matches')}, {plural(run.queued,'application')} started{left(run)?'. Left out: '+left(run):''}.</span></article>)}</details>}
    {message&&<p role="alert">{message}</p>}</section>;
  return <section className="ck-panel ot-list ot-auto"><h2><Always size={18}/>Auto-apply <em className="ot-new">Off</em></h2>
    <p>Optional. Leave this off to apply only to jobs you tap. Turning it on also finds new matching Canadian jobs every 3 hours and fills their forms.</p>
    <fieldset className="ot-ask"><legend>Before it submits</legend>
      <label className="check"><input type="radio" name="ask" checked={ask} onChange={()=>setAsk(true)}/><span><b>Ask me first.</b> I check each filled form and approve it.</span></label>
      <label className="check"><input type="radio" name="ask" checked={!ask} onChange={()=>setAsk(false)}/><span><b>Submit without asking.</b> I see it after it was sent.</span></label></fieldset>
    <details className="ot-details"><summary>Options</summary>
    <label>Job titles (optional)<input value={titles} maxLength={1000} placeholder="Empty means QA and test jobs" onChange={edit(setTitles)}/></label>
    <label>Places (optional)<input value={places} maxLength={600} placeholder="Example: Toronto, Remote" onChange={edit(setPlaces)}/></label>
    <fieldset className="ot-ask"><legend>Work mode</legend><div className="ot-picks">{modeChoices.map(mode=><label className="check" key={mode}><input type="checkbox" checked={modes.includes(mode)} onChange={()=>pick(modes,setModes)(mode)}/>{modeNames[mode]}</label>)}</div></fieldset>
    <fieldset className="ot-ask"><legend>Type of job</legend><div className="ot-picks">{typeChoices.map(type=><label className="check" key={type}><input type="checkbox" checked={types.includes(type)} onChange={()=>pick(types,setTypes)(type)}/>{employmentLabel(type)}</label>)}</div></fieldset>
    <label>Lowest pay, CAD a year (optional)<input value={minPay} inputMode="numeric" maxLength={10} placeholder="Example: 90000" onChange={edit(setMinPay)}/></label>
    <label>Lowest match with your resume<select value={minMatch} onChange={event=>{setMinMatch(Number(event.target.value));setFound(null);}}>{matchChoices.map(value=><option key={value} value={value}>{value?value+'%':'Any'}</option>)}</select></label>
    <small>Many employers do not state the pay, the work mode or the type. Those jobs stay in, so check them before you approve. A job without enough detail for a match is left out when you choose a lowest match.</small>
    <label>Skip job titles with these words<input value={skip} maxLength={1500} onChange={edit(setSkip)}/></label>
    <label>Most applications in a day<select value={perDay} onChange={event=>{setPerDay(Number(event.target.value));setFound(null);}}>{dailyChoices.map(value=><option key={value}>{value}</option>)}</select></label>
    <small>The free browser service runs about 10 minutes a day, which is usually less than 10 forms. The rest wait for the next day.</small>
    <label>Apply to the same company again after<select value={companyDays} onChange={event=>{setCompanyDays(Number(event.target.value));setFound(null);}}>{companyChoices.map(value=><option key={value} value={value}>{value} days</option>)}</select></label></details>
    {!found&&<button className="primary" disabled={busy||!setupReady()} onClick={()=>void act(async()=>{setAll(false);setFound(await autoPreview(now()));})}>{busy?'Checking '+companies().length+' companies…':'Set up Auto-apply'}</button>}
    {found&&<><h3>{found.jobs.length} {found.jobs.length===1?'job matches':'jobs match'} now</h3>{rows(all?found.jobs:found.jobs.slice(0,3))}{!all&&found.jobs.length>3&&<button onClick={()=>setAll(true)}>Show all {found.jobs.length} jobs</button>}{repeats(found.repeats)}
      {found.low>0&&<p>{plural(found.low,'job')} left out below {minMatch}% match.</p>}
      {!!found.held?.length&&<p>Left out because you have an interview or offer there: {found.held.join(', ')}.</p>}
      {!!found.waiting?.length&&<p>You applied here recently, so these wait: {found.waiting.join(', ')}. You can change the number of days in Options.</p>}
      {!pastJobs().length&&<p role="alert">Your list of earlier applications is empty. If you applied with another tool, import that list first under <a href="#applied">Applications</a>. Auto-apply skips those jobs.</p>}
      {!!found.failed.length&&<p>These company lists did not open: {found.failed.join(', ')}.</p>}
      <p>{ask?<><b>Start auto-apply</b> fills the forms for these jobs and for new matches, up to {perDay} a day and one in {companyDays} days for each company. The employer’s form receives your resume while it is filled. Nothing is submitted until you approve it.</>
        :<><b>Start auto-apply</b> submits real applications for these jobs and for new matches, up to {perDay} a day and one in {companyDays} days for each company. It does not ask you before each one, and a sent application cannot be taken back.</>} It uses your original resume. Your resume and answers stay in your private Cloudflare service until you turn this off.</p>
      <div className="actions"><button className="primary" disabled={busy} onClick={()=>void act(async()=>{setStatus(await autoStart(now()));setFound(null);changed();})}><Always size={15}/> Start auto-apply</button><button disabled={busy} onClick={()=>setFound(null)}>Not now</button></div></>}
    {message&&<p role="alert">{message}</p>}</section>;
}
