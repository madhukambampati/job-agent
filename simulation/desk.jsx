import React,{useState,useRef,useMemo} from 'react';
import {createRoot} from 'react-dom/client';
import {ArrowRight,ArrowLeft,Bookmark,Check,ChevronRight,Clock3,FileText,FlaskConical,History,Inbox,
  ListFilter,PanelTop,Play,Pause,Search,Square,RotateCcw,ShieldCheck,CalendarDays,MapPin} from 'lucide-react';
import {age,answers,daily,inbox,initial,jobFor,limit,maxRuns,nextSlot,phases,preview,stats,step,validate,zones} from './engine.mjs';
import {resumes,draftFor} from './fixtures.mjs';

const modes={off:'Off',honest:'Honest',aggressive:'Aggressive'};
const stamp=(at,zone)=>new Intl.DateTimeFormat('en-CA',{timeZone:zone,month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(at);
const resumeName=id=>resumes.find(r=>r.id===id).name;
const name=s=>[s.role||'All roles',s.country||'Any country',s.workplace||'All workplaces',s.minimum+'%+'].join(' · ');
const rowKey=row=>row.run+'-'+row.id;
function Summary({s}){
  return <dl className="summary">
    <div><dt>Search</dt><dd>{name(s)} · {s.employment||'All employment types'}</dd></div>
    <div><dt>Terms</dt><dd>Require {s.include.trim()||'none'} · Exclude {s.exclude.trim()||'none'}</dd></div>
    <div><dt>Companies</dt><dd>{s.companies.trim()||'All samples'} · Exclude {s.avoid.trim()||'none'}</dd></div>
    <div><dt>Documents</dt><dd>{resumeName(s.resume)} · {modes[s.tailoring]} tailoring</dd></div>
    <div><dt>Limits per day</dt><dd>{s.cap} attempts · {s.companyCap} per company</dd></div>
    <div><dt>Company holds</dt><dd>Interview {s.interviews?'on':'off'} · Offer {s.offers?'on':'off'}</dd></div>
    <div><dt>Schedule</dt><dd>{s.times} · {s.zone} · last 48 hours</dd></div>
    <div><dt>Decision</dt><dd>{s.review?'Review each draft':'Automatic simulation for eligible jobs'}</dd></div>
  </dl>;
}
function Settings({s,set,save,searches,review}){
  const field=(k,label,choices)=><label>{label}<select aria-label={label} value={s[k]} onChange={e=>set({...s,[k]:e.target.value})}>
    {choices.map(c=><option key={c[0]} value={c[0]}>{c[1]}</option>)}</select></label>;
  const entry=(k,label,example)=><label>{label}<input maxLength="160" autoComplete="off" spellCheck="false" placeholder={example}
    value={s[k]} onChange={e=>set({...s,[k]:e.target.value})}/></label>;
  const numeric=(k,label,min,max)=><label>{label}<input type="number" min={min} max={max} value={s[k]} required
    onChange={e=>set({...s,[k]:e.target.value===''?'':Number(e.target.value)})}/></label>;
  const toggle=(k,label)=><label className="tick"><input type="checkbox" checked={s[k]} onChange={e=>set({...s,[k]:e.target.checked})}/>{label}</label>;
  const error=validate(s);
  return <section className="panel settings">
    <h2><ListFilter/>Practice plan</h2>
    {searches.length>0 && <label className="saved">Saved searches<select aria-label="Saved searches" value="" onChange={e=>{if(e.target.value)set(searches[Number(e.target.value)-1]);}}>
      <option value="">Load a plan from this session</option>{searches.map((a,i)=><option key={i} value={i+1}>{i+1}. {name(a)}{a.include?' · '+a.include:''}</option>)}</select></label>}
    <div className="fields">
      {field('role','Role',[['','All roles'],['QA','QA & testing'],['Development','Development']])}
      {field('country','Country',[['','Any country'],['Canada','Canada'],['United States','United States']])}
      {field('workplace','Workplace',[['','Any workplace'],['Remote','Remote'],['Hybrid','Hybrid'],['Onsite','Onsite']])}
      {field('employment','Employment',[['','Any type'],['Full-time','Full-time'],['Contract','Contract']])}
    </div>
    <details open={!!(s.include||s.exclude||s.companies||s.avoid)||undefined}><summary>Keywords & companies</summary>
      <p>Use commas to separate sample terms. Match company names exactly.</p>
      {entry('include','Require all terms','SQL, Git')}{entry('exclude','Exclude any term','Billing')}
      {entry('companies','Only these companies','Maple Example')}{entry('avoid','Exclude companies','River Example')}
    </details>
    <h3>Documents & fit</h3>
    <div className="fields">
      {field('resume','Sample resume',resumes.map(r=>[r.id,r.name]))}
      {field('tailoring','Tailoring',Object.entries(modes))}
    </div>
    <p>{s.tailoring==='off'?'Keep the original resume.':s.tailoring==='honest'?'Highlight experience supported by the sample resume.':'Emphasize relevant evidence more strongly. No extra qualifications.'} The match uses the original resume. Keep the same sample resume for each company.</p>
    {numeric('minimum','Minimum estimated match (%)',0,100)}
    <details><summary>Original sample resume</summary><pre>{resumes.find(r=>r.id===s.resume).text}</pre></details>
    <h3>Schedule & limits</h3>
    <div className="fields">{numeric('cap','Attempts per day',1,50)}{numeric('companyCap','Per company / day',1,10)}</div>
    {entry('times','Simulated run times','09:00, 14:00')}
    {field('zone','Time zone',zones.map(z=>[z,z.replaceAll('_',' ')]))}
    <p>Limits count all mock attempts, even failures. They reset at midnight in this zone.</p>
    {toggle('interviews','Hold companies with interviews')}{toggle('offers','Hold companies with offers')}
    {toggle('review','Review every draft before a mock attempt')}
    <p>{s.review?'Only jobs you approve get a mock attempt.':'Automatic simulation still stops for missing facts and human checks.'}</p>
    {error&&<p role="alert">{error}</p>}
    <div className="buttons"><button disabled={!!error} onClick={save}><Bookmark/>Save search</button>
      <button className="primary" disabled={!!error} onClick={review}>Review plan <ArrowRight/></button></div>
  </section>;
}
function Review({s,items,enable,back}){
  const [consent,agree]=useState(false),[automatic,automaticAgree]=useState(false);
  return <section className="panel">
    <h2><ShieldCheck/>Review your simulation</h2><Summary s={s}/>
    <h3>What would happen now</h3>
    <p>{s.review?'Every candidate needs your review.':'Eligible samples can get a mock attempt on your next click to run. Questions and human checks always pause for review.'} No information leaves this file.</p>
    <p>Sample contact details, resume, cover letter and any selected sample answer stay in memory. Each mock attempt uses one slot, even if it fails.</p>
    <details><summary>Current sample candidates ({items.filter(i=>!i.blocked).length})</summary>
      {items.filter(i=>!i.blocked).map(({job:j})=><p key={j.id}><strong>{j.company}</strong> · {j.title} · {routeLabel(j,s)}</p>)}
      <p>We check limits, posting age and duplicates again at each run.</p>
    </details>
    <label className="tick"><input type="checkbox" checked={consent} onChange={e=>agree(e.target.checked)}/>I reviewed these rules and the 48-hour run window.</label>
    {!s.review&&<label className="tick"><input type="checkbox" checked={automatic} onChange={e=>automaticAgree(e.target.checked)}/>I also approve automatic mock attempts when I run or advance the simulation.</label>}
    <div className="buttons"><button onClick={back}><ArrowLeft/>Edit</button><button className="primary" disabled={!consent||(!s.review&&!automatic)}
      onClick={()=>enable(consent,automatic)}>Enable simulation <ArrowRight/></button></div>
  </section>;
}

function Documents({doc}){
  return <div className="documents">
    <h4>Why this score</h4><p>{doc.matched.join(' · ')||'No matching evidence'}</p>
    <p>{doc.gaps.length?'No evidence found · '+doc.gaps.join(', '):'No gaps detected in the compared terms.'}</p>
    <details><summary>Resume evidence & changes</summary>
      {doc.changes.map((item,i)=><div key={i}><strong>Line {item.line} · {item.change}</strong><blockquote>{item.evidence}</blockquote></div>)}
      {!doc.changes.length&&doc.evidence.map((line,i)=><blockquote key={i}>{line}</blockquote>)}
    </details>
    <details><summary>Resume draft</summary><pre>{doc.resume}</pre></details>
    <details><summary>Cover letter</summary><pre>{doc.cover}</pre></details>
  </div>;
}

const routeLabel=(j,s)=>j.outcome==='manual'?'Manual only':j.outcome==='verification'?'Human check':j.outcome==='question'?'Needs input':s.review?'For review':'Mock attempt';
function Preview({items,s,now}){
  const [all,show]=useState(false);
  const [opened,expand]=useState({});
  const recent=items.filter(i=>!i.blocked);
  const visible=all?items:recent;
  return <section className="panel">
    <div className="heading"><h2><Search/>7-day preview</h2><button aria-pressed={all} onClick={()=>show(!all)}>{all?'Show candidates':'Show exclusions'} ({all?recent.length:items.length-recent.length})</button></div>
    <p>{items.filter(i=>!i.reason).length} matches in 7 days · {recent.length} candidates from the last 48 hours. Limits apply during each run. Previewing creates no drafts.</p>
    {validate(s)?<p role="alert">Check the plan to refresh the preview.</p>:
    !visible.length&&<p className="empty">No new candidates. Show exclusions to see why, or change the search.</p>}
    {visible.map(({job:j,fit,blocked})=><details className="result" key={j.id} onToggle={e=>{const on=e.currentTarget.open;expand(v=>({...v,[j.id]:on}));}}>
      <summary><span className="job"><b>{j.title}</b><span>{j.company} · {j.city}</span></span>
        <span className="tag">{fit.score}% fit</span><span className={'badge '+(blocked?'muted':'')}>{blocked||routeLabel(j,s)}</span></summary>
      <p><MapPin/>{j.country} · {j.mode} · {j.type} · {Math.floor(age(j,now))} h ago</p>
      <p>{j.description}</p>{opened[j.id]&&<Documents doc={draftFor(j,s.resume,s.tailoring)}/>}
    </details>)}
  </section>;
}

function TrackerCard({state,row,act}){
  const [answer,pick]=useState('');
  const j=jobFor(row.id),plan=state.runs[row.run-1].plan;
  const active=state.phase==='on'&&row.session===state.session;
  const pending=['review','verification','question'].includes(row.status);
  const reason=row.status==='review'?limit(state,j):'';
  return <article className="record" id={'draft-'+rowKey(row)} tabIndex="-1" aria-label={j.company+' '+j.title}>
    <div className="heading"><div><small>{j.company} · Run {row.run}</small><h3>{j.title}</h3></div>
      <span className={'badge '+(row.reference?'good':row.status==='unknown'||row.status==='failed'?'warn':'')}>{phases[row.status]}</span></div>
    <p>{row.score}% estimated match · {resumeName(plan.resume)} · {modes[plan.tailoring]}</p>
    {row.attempt&&<p>{row.approval} · {stamp(row.attemptAt,plan.zone)}</p>}
    {row.reference&&<p className="confirmed"><Check/>Sample receipt <b>{row.reference}</b></p>}
    {row.status==='manual'&&<p>This sample employer has no automated route. Review the draft only. No form opens.</p>}
    {row.note&&<p>{row.note}</p>}{row.answer&&<p>Sample notice · {row.answer}</p>}
    {row.verified&&<p>Sample human check completed.{row.status==='review'&&' Approval is still required.'}</p>}
    <details><summary><FileText/>Review documents & evidence</summary><p>{j.description}</p><Documents doc={row.documents}/></details>
    {row.status==='question'&&<label>{j.question}<select disabled={!active} value={answer} onChange={e=>pick(e.target.value)}>
      <option value="">Choose a fictional answer</option>{answers.map(a=><option key={a}>{a}</option>)}</select></label>}
    {reason&&<p className="warning">{reason}. No attempt was made.</p>}
    <div className="buttons">
      {row.status==='review'&&<button className="primary" disabled={!active||!!reason} onClick={()=>act('approve')}>Approve mock attempt</button>}
      {row.status==='question'&&<button disabled={!active||!answer} onClick={()=>act('answer',answer)}>Use sample answer</button>}
      {row.status==='verification'&&<button disabled={!active} onClick={()=>act('verify')}>Simulate human check</button>}
      {row.status==='unknown'&&!row.checks&&<button onClick={()=>act('lookup')}>Check mock receipt</button>}
      {pending&&<button disabled={!active} onClick={()=>act('skip')}>Skip</button>}
    </div>
  </article>;
}

function Timeline({state,go}){
  return <section className="panel"><h2><History/>Run history</h2>
    {!state.runs.length&&<p className="empty">No runs yet. Enabling a simulation only sets its schedule.</p>}
    {state.runs.slice().reverse().map(run=>{
      const data=stats(state,run.n);
      return <div key={run.n} className="record">
        <h3>Run {run.n} · {run.scheduled?'Scheduled time':'Run now'}</h3>
        <small>{stamp(run.at,run.plan.zone)} · {run.decisions.length} listings in 48 hours</small>
        <p>{run.decisions.filter(d=>!d.reason).length} drafts · {data.attempts} mock attempts · {data.receipts} receipts · {data.uncertain} unverified · {data.failed} failed · {data.checks} lookups</p>
        <details><summary>Decisions & plan</summary>
          {run.decisions.map(d=><div className="decision" key={d.id}>
            <span>{jobFor(d.id).company} · {jobFor(d.id).title}</span>
            {d.reason?<strong>{d.reason}</strong>:<button onClick={()=>go({id:d.id,run:run.n})}>Open in Tracker</button>}</div>)}
          <Summary s={run.plan}/>
        </details>
      </div>;
    })}
  </section>;
}
function App(){
  const [state,update]=useState(initial),[s,set]=useState(state.settings),[view,changeView]=useState('Plan'),[notice,note]=useState('');
  const [category,choose]=useState('All');
  const [confirmReset,reset]=useState(false);
  const target=useRef(null);
  const items=useMemo(()=>preview(state,s),[state,s]);
  const data=stats(state),mails=inbox(state),active=state.phase==='on',paused=state.phase==='paused';
  const next=active&&state.runs.length<maxRuns?nextSlot(s,state.now,state.slots):null;
  function show(tab,row){
    changeView(tab);note('');choose('All');
    requestAnimationFrame(()=>{const el=row?document.getElementById('draft-'+rowKey(row)):target.current;
      el?.focus({preventScroll:true});el?.scrollIntoView({block:'start'});});
  }
  function action(type,changes={},tab,feedback=''){
    const result=step(state,{type,session:state.session,...changes});
    update(result);
    if(tab)show(tab);
    note(feedback);
  }
  function run(type){
    const result=step(state,{type,session:state.session});
    if(result===state)return;
    const count=result.rows.length-state.rows.length;
    update(result);show(count?'Tracker':'Runs');
    note('Run '+result.runs.length+' · '+(count?count+' new sample drafts.':'No new eligible jobs.')+' No real applications sent.');
  }
  const go=row=>show('Tracker',row);
  const filters=['All',...new Set(mails.map(m=>m.category))];
  return <>
    <header><div className="wrap heading"><div className="brand"><svg viewBox="0 0 36 36" aria-hidden="true"><path fill="#2153ef" d="M2 30 28 2 34 33 21 29 25 14Z"/><path fill="#163297" d="M12 33 25 14 21 29Z"/></svg>AspirantsFor<span>You</span></div>
      <span className="lab"><FlaskConical/>Offline simulation · v0.6.43</span></div></header>
    <main className="wrap" id="offline-auto-apply-v1">
      <div className="heading title"><div><small className="eyebrow">Practice workspace</small><h1>Auto Apply <span className="badge">{state.phase==='summary'?'Reviewing':state.phase}</span></h1></div>
      <button onClick={()=>reset(!confirmReset)}><RotateCcw/>Reset demo</button></div>
      {confirmReset&&<div className="notice">Erase this rehearsal and its saved searches?
        <button onClick={()=>{const clean=initial();update(clean);set(clean.settings);reset(false);show('Plan');}}>Yes, reset</button>
        <button onClick={()=>reset(false)}>Cancel</button></div>}
      <p className="lead">Explore fictional jobs, test your rules and check sample receipts. Nothing is sent. Searches and history last until you reload this file.</p>
      <section className="deck">
        <div className="stats">{[['Mock attempts',data.attempts],['Need review',data.waiting],['Mock receipts',data.receipts],['Unverified',data.uncertain],['Receipt checks',data.checks]].map(([k,v])=><div key={k}><strong>{v}</strong><span>{k}</span></div>)}</div>
        <div className="clock"><span><Clock3/>Sample clock · {stamp(state.now,s.zone)}</span><span>{Math.max(0,s.cap-daily(state,s).length)||0} attempts left today</span></div>
      </section>
      {(active||paused)&&<section className="panel controls">
        <div><h2><CalendarDays/>{next?'Next slot · '+stamp(next.at,s.zone):paused?'Paused':'Run history full'}</h2>
          <p>{state.runs.length>=maxRuns?'Reset the demo to start a new history.':'Only your clicks run the simulation. Advancing the clock runs the next slot.'}</p></div>
        <div className="buttons">
          {active&&<><button className="primary" disabled={!next} onClick={()=>run('now')}><Play/>Run now</button>
            <button disabled={!next} onClick={()=>run('next')}>Advance to next run</button></>}
          <button onClick={()=>action(active?'pause':'resume')}>{active?<Pause/>:<Play/>}{active?'Pause':'Resume'}</button>
          <button className="stop" onClick={()=>action('stop',{},'Plan','Stopped. Pending drafts cancelled. Attempt history kept.')}><Square/>Stop & edit</button>
        </div>
      </section>}
      <nav ref={target} tabIndex="-1" aria-label="Simulation">
        {[[PanelTop,'Plan'],[FileText,'Tracker'],[Inbox,'Inbox'],[History,'Runs']].map(([Icon,tab])=>
          <button key={tab} aria-current={view===tab?'page':undefined} onClick={()=>show(tab)}><Icon/>{tab}</button>)}
      </nav>
      <div role="status">{notice&&<p className="notice">{notice}</p>}</div>
      {view==='Plan'&&<div className="grid">
        {state.phase==='off'?<Settings s={s} set={set} searches={state.searches}
          save={()=>action('save',{settings:s},null,'Search saved for this session. Load it from Saved searches above.')} review={()=>action('review',{settings:s},'Plan')}/>:
        state.phase==='summary'?<Review s={s} items={items} back={()=>action('stop')} enable={(consent,automaticConsent)=>{action('enable',{consent,automaticConsent},null,'Enabled. Choose Run now or advance the sample clock.');window.scrollTo(0,0);}}/>:
        <section className="panel"><h2><ShieldCheck/>Your practice plan</h2><Summary s={s}/><p>Stop to change this plan. Pending drafts will be cancelled. Earlier attempts stay protected.</p></section>}
        <Preview items={items} s={s} now={state.now}/>
      </div>}
      {view==='Tracker'&&<section className="panel"><h2><FileText/>Simulation tracker</h2>
        {!state.rows.length&&<p className="empty">Run a reviewed plan to see sample documents, missing answers and receipts.</p>}
        {[...state.rows].sort((a,b)=>b.run-a.run).map(r=><TrackerCard key={rowKey(r)} row={r} state={state}
          act={(operation,answer)=>action('row',{run:r.run,id:r.id,action:operation,answer})}/>)}</section>}
      {view==='Runs'&&<Timeline state={state} go={go}/>}
      {view==='Inbox'&&<section className="panel"><h2><Inbox/>Sample inbox</h2>
        <p>Fictional messages use the app’s classifier. A category can’t confirm a submission.</p>
        {!mails.length?<p className="empty">Messages appear for sample receipts, reminders and human checks.</p>:<>
          <div className="buttons">{filters.map(f=><button key={f} aria-pressed={category===f} onClick={()=>choose(f)}>{f}</button>)}</div>
          {mails.filter(m=>category==='All'||m.category===category).map(m=>
            <article className="record" key={rowKey(m.row)}><span className="badge">{m.category}</span><h3>{m.subject}</h3>
              <small>{jobFor(m.row.id).company} · {jobFor(m.row.id).title}</small><p>{m.body}</p>
              <button onClick={()=>go(m.row)}>Open in Tracker <ChevronRight/></button></article>)}
        </>}</section>}
      <footer>Fictional data only · No employer or mailbox connection · No background sending</footer>
    </main>
  </>;
}
if(location.protocol==='file:')createRoot(document.getElementById('app')).render(<App/>);
