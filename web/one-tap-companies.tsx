import React,{useEffect,useRef,useState} from 'react';
import {Building2,Plus,Search,X} from 'lucide-react';
import {OneTapButton,cloudNote} from './one-tap-button';
import {appliedBefore,cloudTarget,pastListeners} from './lib/one-tap.mjs';
import {postingAge,rankListings} from './lib/discovery.mjs';
import {addCompany,hiringNow,hiringRole,limit,moreEmployers,boardFit,boardJobs,companies,companyId,followPast,markSeen,pastBoards,removeCompany,starters,syncAuto} from './lib/one-tap-boards.mjs';
import {countries,roleOptions,searchRelevance} from './lib/jobs.mjs';
import {readJobPreferences,workModes} from './lib/job-preferences.mjs';
import {canadaEligibility,paySignal,publishedPay} from './lib/decision.mjs';
import {employmentLabel} from './lib/employment.mjs';

import {feedSignal,getFeedFile,validFeed} from './lib/public-feed';

const modes=new Map(workModes);
const age=(posted,now)=>{const days=Math.floor((now-Date.parse(posted))/86_400_000);return !(days>=0)?'Date unconfirmed':days===0?'today':days===1?'yesterday':days+' days ago';};

// One list for the Jobs and Settings tabs. Boards load once, when a tab first needs them.
export function useCompanies({changed,wanted}) {
  const [list,setList]=useState(companies); const [boards,setBoards]=useState<Record<string,any>>({});
  const [name,setName]=useState(''); const [busy,setBusy]=useState(false); const [message,setMessage]=useState('');
  const [,draw]=useState(0); const started=useRef(false);
  useEffect(()=>{const run=()=>draw(n=>n+1);pastListeners.add(run);return ()=>{pastListeners.delete(run);};},[]);
  const sync=()=>syncAuto().then(changed,reason=>setMessage(reason.message));
  const load=async company=>{
    const id=companyId(company);
    try{const jobs=await boardJobs(company);setBoards(now=>({...now,[id]:{jobs:markSeen(company,jobs)}}));}
    catch(reason){setBoards(now=>({...now,[id]:{error:reason.message}}));}
  };
  useEffect(()=>{
    if(!wanted||started.current) return;
    started.current=true;
    // Three at a time keeps this gentle on the employer sites.
    const queue=[...list];
    void Promise.all([0,1,2].map(async()=>{while(queue.length) await load(queue.shift());}));
  },[wanted]);
  const add=async (...values)=>{
    setBusy(true);setMessage('');
    const added:any[]=[],errors:string[]=[];
    // One employer without an answer does not stop the others.
    for(const value of values) try{added.push(...await addCompany(value));}catch(reason){errors.push((typeof value==='string'?'':value.name+'. ')+reason.message);}
    setList(companies());setBoards(now=>({...now,...Object.fromEntries(added.map(({company,jobs})=>[companyId(company),{jobs:markSeen(company,jobs)}]))}));
    if(added.length){setName('');void sync();}
    setMessage([added.length?'Added '+added.map(({company,jobs})=>company.name+' ('+jobs.length+' open jobs)').join(', ')+'.':'',...errors].filter(Boolean).join(' '));setBusy(false);
  };
  const search=async()=>{
    setBusy(true);setMessage('Checking…');
    try{
      const {total,failed,added,left}=await followPast((done,all)=>setMessage('Checked '+done+' of '+all+' companies…'));
      setList(companies());setBoards(now=>({...now,...Object.fromEntries(added.map(({company,jobs})=>[companyId(company),{jobs:markSeen(company,jobs)}]))}));
      if(added.length) void sync();
      setMessage('Checked '+total+(total===1?' company. ':' companies. ')+(added.length?'Added '+added.map(({company})=>company.name).join(', ')+'.':'No other company has an eligible QA job in Canada today.')
        +(left?' '+left+' more did not fit. Remove a company first.':'')+(failed?' '+failed+' did not respond.':''));
    }catch(reason){setMessage(reason.message);}finally{setBusy(false);}
  };
  const remove=company=>{removeCompany(company);setList(companies());void sync();};
  const waiting=list.filter(company=>!boards[companyId(company)]).length, failed=list.filter(company=>boards[companyId(company)]?.error);
  return {list,boards,name,setName,busy,message,add,search,remove,waiting,failed};
}

export function JobList({from,applied,omitKey=''}) {
  const [saved,setSaved]=useState(readJobPreferences);
  useEffect(()=>{
    const sync=()=>setSaved(readJobPreferences());
    const changed=(event:StorageEvent)=>{
      if(!event.key || ['careerkit:profiles','careerkit:focusCountry','careerkit:jobPreferences'].includes(event.key)) sync();
    };
    window.addEventListener('storage',changed);
    window.addEventListener('pageshow',sync);
    window.addEventListener('focus',sync);
    return ()=>{
      window.removeEventListener('storage',changed);
      window.removeEventListener('pageshow',sync);
      window.removeEventListener('focus',sync);
    };
  },[]);
  // Reset local overrides only when stored preferences actually change.
  return <CompanyJobs key={JSON.stringify(saved)} saved={saved} from={from} applied={applied} omitKey={omitKey}/>;
}

function CompanyJobs({from,applied,omitKey,saved}) {
  const {list,boards,waiting,failed}=from;
  const defaults=saved ?? {role:'qa',country:'canada'};
  // Keep the quick QA / Canada filters available when a preference is unset.
  const initial={...defaults,role:defaults.role||'qa',country:defaults.country==='worldwide'?'canada':defaults.country};
  const [filter,setFilter]=useState(defaults);
  const [ready,setReady]=useState(true); const [fresh,setFresh]=useState(true); const [message,setMessage]=useState(''); const [count,setCount]=useState(20);
  const [older,setOlder]=useState(false); const [reviewCount,setReviewCount]=useState(20);
  const {role,query,country,workplace,type,minSalary,currency,payPeriod}=initial;
  const payLabel=[currency,minSalary && minSalary+'+',payPeriod || (minSalary && 'year')].filter(Boolean).join(' ');
  const options=[
    ['role',role==='qa'?'QA and software testing jobs':roleOptions.find(([id])=>id===role)?.[1]],
    ['query',query],['country',countries.get(country)],
    ['workplace',modes.get(workplace)],['type',employmentLabel(type)],['pay',payLabel],
  ].filter(([,label])=>label);
  const active=key=>key==='pay'?!!(filter.currency||filter.minSalary||filter.payPeriod):!!filter[key]&&filter[key]===initial[key];
  function toggle(key,on) {
    const patch={};
    for(const field of key==='pay'?['currency','minSalary','payPeriod']:[key]) patch[field]=on?initial[field]:'';
    setFilter({...filter,...patch});
  }
  const now=Date.now();
  const rows:any[]=[], unconfirmed:any[]=[];
  let hidden=0;
  for(const company of list) for(const job of boards[companyId(company)]?.jobs??[]) {
    if(ready&&!job.oneTap || omitKey && cloudTarget(job.applyUrl)?.key===omitKey || !older && postingAge(job,now)==='older') continue;
    const gaps=boardFit(job,filter);
    if(gaps===null) continue;
    if(fresh && appliedBefore(job)) {hidden++;continue;}
    if(gaps.length) unconfirmed.push({...job,gaps}); else rows.push(job);
  }
  const ranked=jobs=>rankListings(jobs,now,undefined,'recommended',{},undefined,job=>searchRelevance(job,filter.query||''));
  const render=job=><article key={job.applyUrl}><strong>{job.title}{job.fresh&&postingAge(job,now)==='fresh'&&<em className="ot-new">New to your list</em>}</strong>
    <span>{[job.company,job.location,job.provider==='greenhouse'?'Greenhouse':'Ashby'].filter(Boolean).join(' · ')}</span>
    <span>{[modes.get(job.workplace),canadaEligibility(job),employmentLabel(job.type),publishedPay(job),paySignal(job,filter),
      postingAge(job,now)==='unknown'?'Date unconfirmed':'Posted '+age(job.posted,now)].filter(Boolean).join(' · ')}
      {['old','older'].includes(postingAge(job,now))&&<b className="ot-new">Over 30 days old</b>}</span>
    {job.gaps && <span>Not listed: {job.gaps.join(', ')}</span>}
    <div className="actions"><a href={job.readUrl} target="_blank" rel="noopener noreferrer">Read job</a>
      {job.oneTap&&!job.gaps&&<OneTapButton job={job} notice={setMessage} changed={()=>{}} applied={applied} note={false}/>}</div>
    {!job.oneTap&&<p>Complete this form on the employer’s site.</p>}</article>;
  const feed=useHiringNow(!waiting && initial.country==='canada');
  const hiring=initial.country==='canada' && !waiting ? hiringRole(feed,list,initial.role,appliedBefore).slice(0,Math.max(0,limit-list.length)) : [];
  const hiringLabel=hiring.length+(hiring.length===1?' more company is':' more companies are')+' hiring '+(initial.role==='qa'?'testers':'for this role')+' in Canada';
  return <section className="ck-panel ot-list ot-companies" id="companies"><h2><Building2 size={18}/>{waiting?'Finding jobs…':rows.length+(rows.length===1?' job':' jobs')+(ready?' ready to apply':' from followed companies')}</h2>
    <p>{options.filter(([key])=>active(key)).map(([,label])=>label).join(' · ')||'All roles and locations'} · <a href="/profile/#preferences">Edit preferences</a></p>
    <details className="ot-details"><summary>Filters</summary>
      <p>Changes here affect this list only. Auto-apply uses its own settings.</p>
      {options.map(([key,label])=><label key={key} className="check"><input type="checkbox" checked={active(key)} onChange={e=>toggle(key,e.target.checked)}/>{label} only</label>)}
      <label className="check"><input type="checkbox" checked={ready} onChange={e=>setReady(e.target.checked)}/>Apply here only</label>
      <label className="check"><input type="checkbox" checked={older} onChange={e=>setOlder(e.target.checked)}/>Show postings older than 90 days</label>
      <label className="check"><input type="checkbox" checked={fresh} onChange={e=>setFresh(e.target.checked)}/>Hide jobs I already applied to</label></details>
    <p role="status">{message}</p>
    {!!hiring.length&&<details className="ot-details ot-hiring"><summary>{hiringLabel}</summary>
      <p>Add a company to see its jobs here. Auto-apply, when it is on, uses every company on your list.</p>
      <ul>{hiring.map(({company,titles})=><li key={companyId(company)}><span><strong>{company.name}</strong> {titles.slice(0,2).join(', ')}{titles.length>2&&' and '+(titles.length-2)+' more'}</span>
        <button disabled={from.busy} aria-label={'Add '+company.name} onClick={()=>void from.add(company)}><Plus size={14}/>Add</button></li>)}</ul>
      {hiring.length>1&&<button className="primary" disabled={from.busy} onClick={()=>void from.add(...hiring.map(item=>item.company))}>Add all {hiring.length}</button>}</details>}
    {!!from.message&&<p role="status">{from.message}</p>}
    {waiting>0&&<p>Checking {list.length} {list.length===1?'company':'companies'}…</p>}
    {!waiting&&hidden>0&&<p>{hidden} already applied, hidden.</p>}
    {!!rows.length&&<p>{cloudNote}</p>}
    {ranked(rows).slice(0,count).map(render)}
    {rows.length>count&&<button onClick={()=>setCount(count+20)}>Show more jobs</button>}
    {!waiting&&!rows.length&&!unconfirmed.length&&<p>{list.length?'No new matching jobs today.':'You follow no companies.'} Add companies in <a href="#settings">Settings</a>.</p>}
    {!!unconfirmed.length&&<details className="ot-details"><summary>Review {unconfirmed.length} unconfirmed {unconfirmed.length===1?'job':'jobs'}</summary>
      <p>These listings lack details needed to confirm a match. Read the posting first. You can change this list’s filters above.</p>
      {ranked(unconfirmed).slice(0,reviewCount).map(render)}
      {unconfirmed.length>reviewCount&&<button onClick={()=>setReviewCount(reviewCount+20)}>Show more unconfirmed jobs</button>}
    </details>}
    {!waiting&&!!failed.length&&<p>{failed.length} {failed.length===1?'company list':'company lists'} did not open. See <a href="#settings">Settings</a>.</p>}
  </section>;
}

// Read once, when a tab first needs it. The feed is this site's own public file.
function useHiringNow(open:boolean) {
  const [jobs,setJobs]=useState<any[]>([]);
  useEffect(()=>{
    if(!open||jobs.length) return;
    const stop=new AbortController();
    void (async()=>{
      const response=await fetch('/feed/index.json',{signal:feedSignal(stop.signal),credentials:'omit',redirect:'error',cache:'no-store'});
      const feed=response.ok&&await response.json();
      if(feed&&validFeed(feed)&&feed.indexes.canada) setJobs(await getFeedFile(feed.indexes.canada,stop.signal));
    })().catch(()=>{});
    return ()=>stop.abort();
  },[open]);
  return jobs;
}

export function CompanySettings({from,open}) {
  const {list,boards,name,setName,busy,message,add,search,remove,failed}=from;
  const feed=useHiringNow(open);
  const followed=new Set(list.map(companyId)), rest=moreEmployers.filter(item=>!followed.has(companyId(item)));
  const today=[...rest,...hiringNow(feed,[...list,...starters,...rest])], room=limit-list.length;
  const past=pastBoards().length, more=starters.filter(item=>!list.some(company=>companyId(company)===companyId(item)));
  return <section className="ck-panel ot-list ot-follow"><h2><Building2 size={18}/>Companies ({list.length})</h2>
    <p>Jobs and Auto-apply check these companies.</p>
    {!!list.length&&<div className="ot-chips">{list.map(company=><button key={companyId(company)} aria-label={'Remove '+company.name+' ('+company.provider+')'} onClick={()=>remove(company)}>{company.name}<X size={13}/></button>)}</div>}
    {failed.map(company=><p key={companyId(company)} role="alert">{company.name}. {boards[companyId(company)].error}</p>)}
    <form className="ot-link" onSubmit={event=>{event.preventDefault();void add(name);}}>
      <label>Add a company<input value={name} maxLength={300} onChange={e=>setName(e.target.value)} placeholder="Name, or its Greenhouse or Ashby link"/></label>
      <button className="primary" disabled={busy||!name.trim()}><Plus size={15}/> {busy?'Checking…':'Add company'}</button></form>
    {!!more.length&&<div className="ot-chips"><span>Suggested</span>{more.map(item=><button key={companyId(item)} disabled={busy} onClick={()=>void add(item)}>{item.name}</button>)}{more.length>1&&<button className="primary" disabled={busy} onClick={()=>void add(...more)}>Add all</button>}</div>}
    {!!today.length&&<details className="ot-details"><summary>More employers hiring in Canada ({today.length})</summary>
      <p>Tap one to add it. You can follow {limit}. Auto-apply uses every company on your list.</p>
      <div className="ot-chips">{today.map(item=><button key={companyId(item)} disabled={busy||room<1} onClick={()=>void add(item)}>{item.name}</button>)}
        {today.length>1&&room>1&&<button className="primary" disabled={busy} onClick={()=>void add(...today.slice(0,room))}>Add {Math.min(today.length,room)}</button>}</div></details>}
    {!!past&&<button disabled={busy} onClick={()=>void search()}><Search size={15}/> Check {past} {past===1?'company':'companies'} I applied to before</button>}
    <p role="status">{message}</p>
  </section>;
}
