import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {ArrowUpRight,Copy,UserSearch,X} from 'lucide-react';
import {followUpDate,followUpMessage,noteLimit,peopleSearches,personName} from './lib/follow-up.mjs';
import {activeProfile,readProfiles} from './lib/profiles.mjs';
import {localDateKey} from './lib/calendar.mjs';
import './follow-up.css';

type Item={title:string,company:string,date?:string,recruiter?:string,followup?:string};
const myName=()=>{try{return activeProfile(readProfiles()).bank.name??'';}catch{return '';}};

// The applicant finds and contacts the person. This page never looks anyone up
// or sends a message.
export function FollowUp({item,save}:{item:Item,save?:(changes:{recruiter:string,followup:string})=>boolean}) {
  const [open,setOpen]=useState(false);
  return <><button onClick={()=>setOpen(true)}><UserSearch size={15}/> Find hiring manager</button>
    {open&&createPortal(<Sheet item={item} save={save} close={()=>setOpen(false)}/>,document.body)}</>;
}

function Sheet({item,save,close}:{item:Item,save?:(changes:{recruiter:string,followup:string})=>boolean,close:()=>void}) {
  const ref=useRef<HTMLDialogElement>(null);
  const today=localDateKey();
  const [contact,setContact]=useState(item.recruiter??'');
  const [date,setDate]=useState(item.followup||followUpDate(item.date??'',today));
  const [kind,setKind]=useState<'note'|'email'>('note');
  const [edited,setEdited]=useState<string|null>(null);
  const [message,setMessage]=useState('');
  useEffect(()=>{ref.current?.showModal();},[]);
  const searches=peopleSearches(item);
  const text=edited??followUpMessage({...item,person:personName(contact),name:myName()},kind)??'';
  const pick=(next:'note'|'email')=>{setKind(next);setEdited(null);setMessage('');};
  return <dialog ref={ref} className="follow-up" aria-labelledby="follow-up-title" onClose={close}>
    <div className="fu-head"><h2 id="follow-up-title">Follow up</h2>
      <button aria-label="Close" onClick={()=>ref.current?.close()}><X size={18}/></button></div>
    <p><strong>{item.title}</strong> · {item.company}</p>
    <h3>1. Find the person</h3>
    {searches.length ? <><div className="fu-links">{searches.map(search=><a key={search.label} href={search.url} target="_blank" rel="noopener noreferrer">{search.label} <ArrowUpRight size={15} aria-hidden/></a>)}</div>
      <p className="muted">These open a search. Check that the person works there now and leads this team.</p></>
      : <p>Add the company name to this application first.</p>}
    <label>Their name or profile link<input value={contact} maxLength={400} onChange={e=>{setContact(e.target.value);setEdited(null);}} placeholder="Name, title or LinkedIn link"/></label>
    <h3>2. Send a short message</h3>
    <div className="fu-kinds" role="group" aria-label="Message type">
      <button aria-pressed={kind==='note'} onClick={()=>pick('note')}>LinkedIn note</button>
      <button aria-pressed={kind==='email'} onClick={()=>pick('email')}>Email</button></div>
    <textarea aria-label="Message" rows={kind==='note'?5:9} value={text} maxLength={kind==='note'?noteLimit:4000} onChange={e=>setEdited(e.target.value)}/>
    {kind==='note'&&<small>{text.length} of {noteLimit} characters</small>}
    <button className="primary" onClick={()=>navigator.clipboard.writeText(text).then(()=>setMessage('Copied. Paste it on LinkedIn or in your email and send it yourself.'),()=>setMessage('Could not copy. Select the text and copy it.'))}><Copy size={15}/> Copy message</button>
    {save&&<><h3>3. Remember it</h3>
      <label>Follow up on<input type="date" value={date} min={today} onChange={e=>setDate(e.target.value)}/></label>
      <button onClick={()=>{if(save({recruiter:contact.trim(),followup:date}))ref.current?.close();else setMessage('Could not save. Reload Tracker and try again.');}}>Save to Tracker</button></>}
    <p role="status">{message}</p>
  </dialog>;
}
