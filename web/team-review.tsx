import React,{useState} from 'react';
import {teamContacts,teamFileLimit,searchPlan} from './lib/team-contacts.mjs';

export function TeamReview({company,title,choose}:{company:string,title:string,choose:(value:string)=>void}) {
  const [website,setWebsite]=useState('');
  const [list,setList]=useState<ReturnType<typeof teamContacts>>([]);
  const [note,setNote]=useState('');
  const generation=React.useRef(0);
  function clear() {generation.current++;setList([]);setNote('');}
  async function review(file?:File) {
    clear();
    if(!file) return;
    const run=generation.current;
    if(file.size>teamFileLimit) return setNote('Choose a JSON file up to 256 KB.');
    try {
      const text=await file.text();
      if(run!==generation.current) return;
      const result=teamContacts(text,company,title,website);
      setList(result);
      setNote(result.length?'Possible contacts only. Check who owns this opening before using a name.':'No relevant current role matched both company and domain.');
    } catch {setNote('Check the company domain and file. Use a Crustdata Person Search export with up to 100 profiles.');}
  }
  const plan=searchPlan(website,title);
  return <details className="fu-review" onToggle={e=>{if(!e.currentTarget.open)clear();}}>
    <summary>Check a hiring-team export</summary>
    <p>Use a Crustdata Person Search JSON file you have permission to use. We check current roles at {company} on this device. No paid lookup or outreach.</p>
    <label>Official company domain<input value={website} placeholder="company.example" maxLength={253}
      autoComplete="off" onChange={e=>{clear();setWebsite(e.target.value);}}/></label>
    {plan && <details><summary>Preview search for {plan.filters.conditions[0].value}</summary>
      <p>Optional Crustdata search via a licensed service such as Monid. Running it elsewhere may cost money. This site only prepares the query.</p>
      <label>Search request<textarea readOnly rows={6} value={JSON.stringify(plan,null,2)}/></label>
    </details>}
    <label>Review contacts locally<input type="file" accept=".json" disabled={!website.trim()}
      onChange={e=>{void review(e.target.files?.[0]); e.target.value='';}}/></label>
    <p role="status">{note}</p>
    {list.map(person=><div className="fu-person" key={person.name}>
      <strong>{person.name} · {person.title}</strong>
      <small>{person.label} · {company} · {person.host} in the export</small>
      <button type="button" onClick={()=>{choose([person.name,person.title].join(', ')); clear();}}>Use {person.name} in draft</button>
    </div>)}
    {!!list.length && <p>Only save a contact in Tracker if your licence allows it. Close this section to clear these results.</p>}
  </details>;
}
