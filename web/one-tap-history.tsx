import React,{useState} from 'react';
import {CopyCheck,FileUp} from 'lucide-react';
import {applyLabel,forgetPast,importPast,pastId,pastJobs} from './lib/one-tap.mjs';

export function AlreadyApplied({changed}) {
  const [query,setQuery]=useState(''); const [message,setMessage]=useState(''); const [busy,setBusy]=useState(false); const [sure,setSure]=useState(false);
  const rows=pastJobs(), sources=Object.entries(rows.reduce((all,row)=>({...all,[applyLabel(row.source)]:(all[applyLabel(row.source)]??0)+1}),{} as Record<string,number>));
  const words=query.trim().toLowerCase(), found=words?rows.filter(row=>(row.company+' '+row.title+' '+row.key).toLowerCase().includes(words)):[];
  const act=async work=>{setBusy(true);setMessage('');try{setMessage(await work()??'');changed();}catch(reason){setMessage(reason.message);}finally{setBusy(false);}};
  const load=<>
    <label className="ot-file"><FileUp size={16}/>{busy?'Working…':'Import a list from another tool (CSV)'}<input type="file" accept=".csv,text/csv" disabled={busy} onChange={event=>{
      const input=event.target,file=input.files?.[0]; if(!file) return;
      void act(async()=>{if(file.size>1_500_000) throw new Error('This file is too large.');
        const {added,found,skipped}=await importPast(await file.text());
        return 'Added '+added+' of '+found+' applications.'+(found-added?' '+(found-added)+' were already in the list.':'')+(skipped?' '+skipped+(skipped===1?' row':' rows')+' had no company, title or link.':'');}).finally(()=>{input.value='';});
    }}/></label>
    <p>The first row needs the names company, title, url, date and source.</p>
  </>;
  return <section className="ck-panel ot-list ot-history" id="applied"><h2><CopyCheck size={18}/>Already applied ({rows.length})</h2>
    <p>Apply and Auto-apply skip jobs on this list to prevent duplicate applications.</p>
    {!!sources.length&&<p>{sources.map(([name,count])=>name+' '+count).join(' · ')}</p>}
    {!rows.length&&load}
    <p role="status">{message}</p>
    {!!rows.length&&<><label>Search the list<input type="search" value={query} maxLength={120} placeholder="Company or job title" onChange={event=>setQuery(event.target.value)}/></label>
      {words&&!found.length&&<p>No match.</p>}
      {found.slice(0,20).map(row=><article key={pastId(row)}><strong>{row.title||'Job without a title'}</strong><span>{[row.company,applyLabel(row.source),row.date].filter(Boolean).join(' · ')}</span>
        <div className="actions"><button disabled={busy} onClick={()=>void act(async()=>{await forgetPast(row);return 'Removed. This job can be applied to again.';})}>Remove from list</button></div></article>)}
      {found.length>20&&<p>Showing 20 of {found.length}.</p>}
      <details className="ot-details"><summary>Import or clear the list</summary>{load}
      <div className="actions">{sure?<><button disabled={busy} onClick={()=>void act(async()=>{await forgetPast();setSure(false);return 'The list is empty.';})}>Yes, clear all {rows.length}</button><button onClick={()=>setSure(false)}>Keep the list</button></>:<button disabled={busy} onClick={()=>setSure(true)}>Clear the list</button>}</div></details></>}
  </section>;
}
