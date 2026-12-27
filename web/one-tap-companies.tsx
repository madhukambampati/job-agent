import React,{useEffect,useState} from 'react';
import {Building2,Plus,Search,X} from 'lucide-react';
import {OneTapButton} from './one-tap-button';
import {appliedBefore,pastListeners} from './lib/one-tap.mjs';
import {addCompany,boardJobs,companies,companyId,followPast,markSeen,pastBoards,removeCompany,starters,syncAuto} from './lib/one-tap-boards.mjs';

const age=posted=>{const days=Math.floor((Date.now()-Date.parse(posted))/86_400_000);return !(days>=0)?'':days===0?'Today':days===1?'Yesterday':days<60?days+' days ago':'Over 2 months ago';};

export function Companies({applied,changed}) {
  const [list,setList]=useState(companies); const [boards,setBoards]=useState<Record<string,any>>({});
  const [name,setName]=useState(''); const [busy,setBusy]=useState(false); const [message,setMessage]=useState('');
  const [testing,setTesting]=useState(true); const [canada,setCanada]=useState(true);
  const [ready,setReady]=useState(true); const [fresh,setFresh]=useState(true); const [,draw]=useState(0);
  useEffect(()=>{const run=()=>draw(n=>n+1);pastListeners.add(run);return ()=>{pastListeners.delete(run);};},[]);
  const sync=()=>syncAuto().then(changed,reason=>setMessage(reason.message));
  const load=async company=>{
    const id=companyId(company);
    try{const jobs=await boardJobs(company);setBoards(now=>({...now,[id]:{jobs:markSeen(company,jobs)}}));}
    catch(reason){setBoards(now=>({...now,[id]:{error:reason.message}}));}
  };
  useEffect(()=>{let live=true;void (async()=>{
    // Three at a time keeps this gentle on the employer sites.
    const queue=[...list];
    await Promise.all([0,1,2].map(async()=>{while(live&&queue.length) await load(queue.shift());}));
  })();return ()=>{live=false;};},[]);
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
      setMessage('Checked '+total+(total===1?' company. ':' companies. ')+(added.length?'Added '+added.map(({company})=>company.name).join(', ')+'.':'No other company has a 1-tap QA job in Canada today.')
        +(left?' '+left+' more did not fit. Remove a company first.':'')+(failed?' '+failed+' did not respond.':''));
    }catch(reason){setMessage(reason.message);}finally{setBusy(false);}
  };
  const all=list.flatMap(company=>(boards[companyId(company)]?.jobs??[]).map(job=>({...job,company:company.name})))
    .filter(job=>(!testing||job.testing)&&(!canada||job.countries.includes('canada'))).sort((a,b)=>b.posted.localeCompare(a.posted));
  const tap=all.filter(job=>!ready||job.oneTap), rows=tap.filter(job=>!fresh||!appliedBefore(job)), past=pastBoards().length;
  const waiting=list.filter(company=>!boards[companyId(company)]).length, failed=list.filter(company=>boards[companyId(company)]?.error);
  const more=starters.filter(item=>!list.some(company=>companyId(company)===companyId(item)));
  return <section className="ck-panel ot-list ot-companies" id="companies"><h2><Building2 size={18}/>Company jobs</h2>
    <p>Add companies you like. Their open jobs load live from the employer’s own list each time you open this page.</p>
    <form className="ot-link" onSubmit={event=>{event.preventDefault();void add(name);}}>
      <label>Company name or its Greenhouse or Ashby page<input value={name} maxLength={300} onChange={e=>setName(e.target.value)} placeholder="Example: StackAdapt"/></label>
      <button className="primary" disabled={busy||!name.trim()}><Plus size={15}/> {busy?'Checking…':'Add company'}</button></form>
    {!!more.length&&<div className="ot-chips"><span>Try</span>{more.map(item=><button key={companyId(item)} disabled={busy} onClick={()=>void add(item)}>{item.name}</button>)}{more.length>1&&<button className="primary" disabled={busy} onClick={()=>void add(...more)}>Add all</button>}</div>}
    {!!past&&<button disabled={busy} onClick={()=>void search()}><Search size={15}/> Check {past} {past===1?'company':'companies'} I applied to before</button>}
    <p role="status">{message}</p>
    {!!list.length&&<>
      <div className="ot-chips"><span>Your companies</span>{list.map(company=><button key={companyId(company)} aria-label={'Remove '+company.name+' ('+company.provider+')'} onClick={()=>{removeCompany(company);setList(companies());void sync();}}>{company.name}<X size={13}/></button>)}</div>
      <label className="check"><input type="checkbox" checked={testing} onChange={e=>setTesting(e.target.checked)}/>QA and software testing jobs only</label>
      <label className="check"><input type="checkbox" checked={canada} onChange={e=>setCanada(e.target.checked)}/>Canada only</label>
      <label className="check"><input type="checkbox" checked={ready} onChange={e=>setReady(e.target.checked)}/>1-tap jobs only</label>
      <label className="check"><input type="checkbox" checked={fresh} onChange={e=>setFresh(e.target.checked)}/>Hide jobs I already applied to</label>
      {failed.map(company=><p key={companyId(company)} role="alert">{company.name}. {boards[companyId(company)].error}</p>)}
      <h3>{waiting?'Loading…':rows.length+(rows.length===1?' job':' jobs')}</h3>
      {!waiting&&tap.length>rows.length&&<p>{tap.length-rows.length} already applied, hidden.</p>}
      {rows.slice(0,100).map(job=><article key={job.applyUrl}><strong>{job.title}{job.fresh&&<em className="ot-new">New</em>}</strong>
        <span>{[job.company,job.location,age(job.posted)].filter(Boolean).join(' · ')}</span>
        <div className="actions"><OneTapButton job={job} notice={setMessage} changed={()=>{}} applied={applied}/><a href={job.readUrl} target="_blank" rel="noopener noreferrer">Read job</a></div>
        {!job.oneTap&&<p>This employer uses its own form, so 1-tap does not work here.</p>}</article>)}
      {rows.length>100&&<p>Showing the newest 100. Use the filters to see fewer.</p>}
      {!waiting&&!rows.length&&<p>No matching jobs at these companies today.</p>}
    </>}
  </section>;
}
