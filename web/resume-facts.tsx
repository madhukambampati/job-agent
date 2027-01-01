import React,{useMemo,useState} from 'react';
import {buildLedger,factKinds} from './lib/fact-ledger.mjs';

// What the site reads from the default resume, with the line it came from.
export default function ResumeFacts({text}:{text:string}) {
  const [open,setOpen]=useState(false);
  const facts=useMemo(()=>open?buildLedger(text):[],[open,text]);
  return <details className="panel resume-facts" onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary>Facts found in your resume</summary>
    <p>Tailored resumes and letters are checked against your resume before you approve them. If something here is wrong or missing, correct your resume and save it again.</p>
    {Object.entries(factKinds).map(([kind,label])=>{
      const rows=facts.filter(fact=>fact.kind===kind);
      return !!rows.length && <div key={kind}><h3>{label} · {rows.length}</h3>
        <ul>{rows.slice(0,60).map(fact=><li key={fact.value} title={fact.quote}>{fact.value} <small>Line {fact.line}</small></li>)}</ul></div>;
    })}
    {open && !facts.length && <p>No facts could be read from this resume.</p>}
  </details>;
}
