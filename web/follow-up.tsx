import {TeamReview} from './team-review';
import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {ArrowUpRight,Copy,UserSearch,X} from 'lucide-react';
import {followUpDate,followUpMessage,lastFollowUp,mailDraft,noteLimit,peopleSearches,personName,reviewedRecruiterNames} from './lib/follow-up.mjs';
import {contactEndpoint} from './lib/posting-contact.mjs';
import {activeProfile,readProfiles} from './lib/profiles.mjs';
import {scoreResume} from './lib/scoring.mjs';
import {localDateKey} from './lib/calendar.mjs';
import './follow-up.css';

type Item={id?:string,title:string,company:string,url?:string,date?:string,recruiter?:string,followup?:string,timeline?:{kind:string,at:string}[]};
const myName=()=>{try{return activeProfile(readProfiles()).bank.name??'';}catch{return '';}};

// Skills that both the posting and the applicant's saved resume mention. Worked out here, on this device.
function sharedSkills(text:string,title:string):string[] {
  try {
    const {resumes,defaultResumeId}=activeProfile(readProfiles()) as any, resume=resumes.find((item:any)=>item.id===defaultResumeId)??resumes[0];
    if(!text||!resume?.text) return [];
    return [...new Set<string>(scoreResume(resume.text,text,title).breakdown.filter((row:any)=>row.kind==='skill'&&row.evidence).map((row:any)=>row.skill))].slice(0,3);
  } catch {return [];}
}

type Person={name:string,title:string,email:string,quote:string};
type Found={contact:{name:string,title:string}|null,people:Person[],text:string,read:boolean};
const isPerson=(item:any):item is Person=>['name','title','email','quote'].every(key=>typeof item?.[key]==='string');
// Opening this window reads the employer's public posting once, in the isolated
// posting reader. Nothing about the applicant leaves with that request.
function usePostingContact(url='') {
  const [state,setState]=useState<Found&{busy:boolean}>(()=>({contact:null,people:[],text:'',read:false,busy:Boolean(contactEndpoint(url))}));
  useEffect(()=>{
    if(!contactEndpoint(url)) return;
    let worker:Worker|undefined;
    const finish=(next:Found)=>{window.clearTimeout(timer);worker?.terminate();worker=undefined;setState({...next,busy:false});};
    const nothing={contact:null,people:[],text:'',read:false}, timer=window.setTimeout(()=>finish(nothing),15000);
    try {
      worker=new Worker(new URL('./lib/greenhouse-worker.ts',import.meta.url),{type:'module'});
      worker.onerror=event=>{event.preventDefault();finish(nothing);};
      worker.onmessage=({data})=>{
        const {name,title}=data?.contact??{};
        finish({contact:typeof name==='string'&&typeof title==='string'&&(name||title)?{name,title}:null,people:(Array.isArray(data?.people)?data.people:[]).filter(isPerson),text:typeof data?.text==='string'?data.text:'',read:data?.read===true});
      };
      worker.postMessage({contactLink:url});
    } catch {finish(nothing);}
    return ()=>{window.clearTimeout(timer);worker?.terminate();};
  },[url]);
  return state;
}

// The applicant checks and contacts the person. This page never sends a message.
type FollowUpProps={item:Item,mail?:{applicationId:string,category:string,read:boolean,sender:string}[],save?:(changes:{recruiter:string,followup:string,sent?:boolean})=>boolean};
export function FollowUp({item,save,mail}:FollowUpProps) {
  const [open,setOpen]=useState(false);
  return <><button onClick={()=>setOpen(true)}><UserSearch size={15}/> Search for hiring manager</button>
    {open&&createPortal(<Sheet item={item} mail={mail} save={save} close={()=>setOpen(false)}/>,document.body)}</>;
}

function Sheet({item,save,mail,close}:FollowUpProps&{close:()=>void}) {
  const names=React.useMemo(()=>reviewedRecruiterNames(mail,item.id),[mail,item.id]);
  const ref=useRef<HTMLDialogElement>(null);
  const today=localDateKey();
  const [contact,setContact]=useState(item.recruiter??'');
  const [date,setDate]=useState(item.followup||followUpDate(item.date??'',today));
  const [kind,setKind]=useState<'note'|'email'>('note');
  const [edited,setEdited]=useState<string|null>(null);
  const [message,setMessage]=useState('');
  useEffect(()=>{ref.current?.showModal();},[]);
  const posting=usePostingContact(item.url), stated=posting.contact;
  const statedText=stated?[stated.name,stated.title].filter(Boolean).join(', '):'';
  // A name the applicant typed or saved is never replaced.
  useEffect(()=>{if(stated?.name) setContact(now=>now||statedText);},[stated?.name,statedText]);
  const searches=peopleSearches(item,stated);
  const skills=React.useMemo(()=>sharedSkills(posting.text,item.title),[posting.text,item.title]);
  const text=edited??followUpMessage({...item,person:personName(contact),name:myName(),skills},kind)??'';
  const pick=(next:'note'|'email')=>{setKind(next);setEdited(null);setMessage('');};
  return <dialog ref={ref} className="follow-up" aria-labelledby="follow-up-title" onClose={close}>
    <div className="fu-head"><h2 id="follow-up-title">Follow up</h2>
      <button aria-label="Close" onClick={()=>ref.current?.close()}><X size={18}/></button></div>
    <p><strong>{item.title}</strong> · {item.company}</p>
    {lastFollowUp(item)&&<p className="fu-stated">You recorded a follow-up on {new Date(lastFollowUp(item)).toLocaleDateString(undefined,{month:'long',day:'numeric'})}.</p>}
    <h3>1. Find the person</h3>
    {posting.busy?<p role="status">Checking the job posting…</p>:stated?<p className="fu-stated"><span>From the job posting, this role reports to</span><strong>{stated.name||stated.title}</strong>{stated.name&&stated.title&&<span>{stated.title}</span>}</p>
      :posting.read&&<p>The job posting does not say who this role reports to.</p>}
    {posting.people.map(person=><div className="fu-person" key={person.quote}>
      <strong>{[person.name,person.title].filter(Boolean).join(', ')||'Contact address'}</strong>{person.email&&<span>{person.email}</span>}
      <small>The job posting says: “{person.quote}”</small>
      <div className="actions">{person.name&&<button onClick={()=>{setContact([person.name,person.title].filter(Boolean).join(', '));setEdited(null);}}>Use this name</button>}
        {person.email&&<a href={mailDraft(person.email,item.title,followUpMessage({...item,person:person.name||personName(contact),name:myName(),skills},'email'))}>Open an email draft</a>}</div></div>)}
    {!!names.length&&<div className="fu-person">
      <strong>From linked recruiter messages</strong>
      <small>Check the original sender. A display name alone cannot confirm identity or who manages the team.</small>
      {names.map(name=><button key={name} disabled={!!contact.trim()||edited!==null} onClick={()=>setContact(name)}>Use {name} in draft</button>)}
      {edited!==null?<small>Your edited message is preserved.</small>:!!contact.trim()&&<small>Clear the name below to choose another contact.</small>}
    </div>}
    {searches.length ? <><div className="fu-links">{searches.map(search=><a key={search.label} href={search.url} target="_blank" rel="noopener noreferrer">{search.label} <ArrowUpRight size={15} aria-hidden/></a>)}</div>
      <p className="muted">These open a search, so the results are not confirmed. Check that the person works there now and leads this team.</p></>
      : <p>Add the company name to this application first.</p>}
    {item.company && <TeamReview company={item.company} title={item.title} choose={value=>{setContact(value);setEdited(null);}}/>}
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
      <button onClick={()=>{if(save({recruiter:contact.trim(),followup:date}))ref.current?.close();else setMessage('Could not save. Reload Tracker and try again.');}}>Save to Tracker</button>
      <button onClick={()=>{if(save({recruiter:contact.trim(),followup:'',sent:true}))ref.current?.close();else setMessage('Could not save. Reload Tracker and try again.');}}>I sent it</button></>}
    <p role="status">{message}</p>
  </dialog>;
}
