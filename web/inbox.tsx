import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Download, Inbox, Mail, MailOpen, Search, Trash2, Upload, X } from 'lucide-react';
import { categories, MAX_MESSAGE_BYTES, MAX_MESSAGES, parseEmail, validateInbox } from './lib/inbox.mjs';
import { download, saveLocal } from './lib/local.mjs';
import './inbox.css';

type Message = {
  id:string, sender:string, subject:string, body:string, date:string, category:string, read:boolean, applicationId:string,
};
type Role = {id:string, title:string, company:string, country:string, url:string};
const label=(r:Role)=>[r.title,r.company,r.country].filter(Boolean).join(' · ');
const stamp=(value:string)=>value ? new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}) : 'Date unavailable';
const subject=(m:Message)=>m.subject || '(No subject)';
const sender=(m:Message)=>m.sender || 'Sender unavailable';

function readInbox(): Message[] | null {
  try {
    return validateInbox(JSON.parse(localStorage.getItem('careerkit:inbox') ?? '[]'));
  } catch { return null; }
}

export function useInbox() {
  const [mail,setMail]=useState(readInbox);
  useEffect(()=>{
    const sync=(event:StorageEvent)=>{
      if (!event.key || event.key==='careerkit:inbox') setMail(readInbox());
    };
    window.addEventListener('storage',sync);
    return ()=>window.removeEventListener('storage',sync);
  },[]);
  function save(rows:Message[]) {
    const current=readInbox();
    if (JSON.stringify(current)!==JSON.stringify(mail)) {
      setMail(current);
      throw new Error('Inbox changed in another tab. Check the latest messages first.');
    }
    const next:Message[]=validateInbox(rows);
    if (!saveLocal('inbox',next)) throw new Error('Storage is full or unavailable. Your changes were not saved.');
    setMail(next);
  }
  return {mail,save};
}

function Headers({message}:{message:Message}) {
  return <>
    <h3>{subject(message)}</h3>
    <p className="mail-from">{sender(message)}</p>
    <small>{stamp(message.date)}</small>
  </>;
}

function Assign({message,roles,change}:{message:Message, roles:Role[], change:(m:Message)=>void}) {
  const linked=roles.some(r=>r.id===message.applicationId);
  return <div className="mail-assign">
    <label>Category
      <select value={message.category} onChange={e=>change({...message,category:e.target.value})}>
        {categories.map(value=><option key={value}>{value}</option>)}
      </select>
    </label>
    <label>Link to application
      <select value={linked?message.applicationId:''} onChange={e=>change({...message,applicationId:e.target.value})}>
        <option value="">Unlinked</option>
        {roles.map(r=><option key={r.id} value={r.id}>{label(r)}</option>)}
      </select>
    </label>
  </div>;
}

function ImportMessage({close,add,mail,roles,initialRole}:{
  close:()=>void,add:(m:Message)=>void,mail:Message[],roles:Role[],initialRole:string,
}) {
  const ref=useRef<HTMLDialogElement>(null);
  const [text,setText]=useState('');
  const [busy,setBusy]=useState(false);
  const [preview,setPreview]=useState<Message>();
  const [error,setError]=useState('');
  useEffect(()=>{ref.current?.showModal();},[]);
  async function read(file?:File) {
    setBusy(true);setError('');
    try {
      if (file && file.size>MAX_MESSAGE_BYTES) throw new Error('Choose a message up to 1 MiB.');
      const parsed=await parseEmail(file?new Uint8Array(await file.arrayBuffer()):text);
      if (mail.some(m=>m.id===parsed.id)) throw new Error('That message is already in your inbox.');
      setPreview({...parsed,applicationId:roles.some(r=>r.id===initialRole)?initialRole:''});
      setText('');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not read this email.'); }
    finally { setBusy(false); }
  }
  function submit() {
    if (!preview) return;
    try {
      if (mail.some(m=>m.id===preview.id)) throw new Error('That message is already in your inbox.');
      if (preview.applicationId && !roles.some(r=>r.id===preview.applicationId))
        throw new Error('The selected application changed. Select another application.');
      add(preview);
      ref.current?.close();
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to save the message.'); }
  }
  return <dialog ref={ref} aria-labelledby="mail-import-title" className="mail-import" onClose={close}>
    <div className="tr-head">
      <h2 id="mail-import-title">{preview?'Review message':'Import email'}</h2>
      <button aria-label="Close import" onClick={()=>ref.current?.close()}><X size={18}/></button>
    </div>
    {preview ? <>
      <p>Check the suggested category, application and content before saving. Remove sensitive information in your source if needed.</p>
      <Headers message={preview}/>
      <Assign message={preview} roles={roles} change={setPreview}/>
      <div className="mail-body">{preview.body}</div>
      <div className="tr-actions">
        <button onClick={()=>{setPreview(undefined);setError('');}}>Choose another</button>
        <button className="primary" onClick={submit}>Save message</button>
      </div>
    </> : <>
      <p>Open the original message in your email app and download it as .eml or copy its source. Attachments are ignored. Links and common verification codes are masked. Never paste sign-in codes or passwords.</p>
      <label className="mail-drop">Choose .eml file
        <input type="file" disabled={busy} accept=".eml,message/rfc822" onChange={event=>{
          const file=event.target.files?.[0];event.target.value='';if(file)void read(file);
        }}/>
      </label>
      <label>Or paste email source
        <textarea spellCheck={false} autoComplete="off" rows={6} maxLength={MAX_MESSAGE_BYTES}
          placeholder={'From: …\nSubject: …\n\nMessage text'} disabled={busy} value={text} onChange={e=>setText(e.target.value)}/>
      </label>
      <button className="primary" onClick={()=>void read()} disabled={busy||!text.trim()}>{busy?'Reading…':'Preview message'}</button>
    </>}
    {!!error&&<p role="alert">{error}</p>}
    <small>Private to this browser profile. Check the original email for sender identity, links and verification.</small>
  </dialog>;
}

// Tracker restores issue fresh IDs. Relink only exact, unique role snapshots
// from an explicitly approved Inbox backup. Never change an application.
function descriptor({title,company,country,url}:Role) {
  return JSON.stringify([company,title,country,url]);
}
function backup(mail:Message[],roles:Role[]) {
  const ids=new Set(mail.map(m=>m.applicationId));
  const links=roles.filter(r=>ids.has(r.id)).map(r=>[r.id,descriptor(r)]);
  download('aspirantsforyou-inbox.json',JSON.stringify({kind:'careerkit-inbox',version:1,mail,links}),'application/json');
}
async function restore(file:File,roles:Role[],save:(m:Message[])=>void) {
  if (file.size>8_000_000) throw new Error('Inbox backup is too large.');
  let rows:Message[];
  try {
    const data=JSON.parse(await file.text());
    if (data?.kind!=='careerkit-inbox'||data.version!==1||!Array.isArray(data.links)||data.links.length>MAX_MESSAGES)
      throw new Error();
    const mail:Message[]=validateInbox(data.mail);
    const roleIds=new Map<string,string>();
    for(const r of roles) {
      const key=descriptor(r);
      roleIds.set(key,roleIds.has(key)?'':r.id);
    }
    const remap=new Map<string,string>();
    for (const link of data.links) {
      if (!Array.isArray(link)||link.length!==2||link.some(x=>typeof x!=='string')||remap.has(link[0])) throw new Error();
      if (!link[0]) throw new Error();
      remap.set(link[0],roleIds.get(link[1])??'');
    }
    rows=mail.map(m=>({...m,applicationId:remap.get(m.applicationId)??''}));
  } catch { throw new Error('Invalid inbox backup. Your current messages were kept.'); }
  const count=rows.filter(m=>m.applicationId).length;
  if (!confirm('Replace this inbox with '+rows.length+' messages? '+count+' will link to matching applications. Only restore a backup you trust.')) return false;
  save(rows);
  return true;
}

export default function ApplicationInbox({store,roles,initialRole,open}:{
  store:ReturnType<typeof useInbox>, roles:Role[], initialRole:string, open:(id:string)=>void,
}) {
  const {mail,save}=store;
  const [importing,setImporting]=useState(false);
  const [selected,setSelected]=useState('');
  const [category,setCategory]=useState('');
  const [query,setQuery]=useState('');
  const [role,setRole]=useState(initialRole);
  const [unread,setUnread]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const detail=useRef<HTMLElement>(null);
  const opener=useRef<HTMLButtonElement|null>(null);
  const search=useRef<HTMLInputElement>(null);
  useEffect(()=>{if(selected)detail.current?.focus();},[selected]);
  if (!mail) return <p role="alert">Cannot read your local inbox. Check browser storage before importing more messages.</p>;
  const byId=new Map(roles.map(r=>[r.id,r]));
  const selectedRole=byId.has(role)?role:'';
  const term=query.trim().toLowerCase();
  const matches=mail.filter(m=>{
    const linked=byId.get(m.applicationId);
    return (!unread||!m.read)&&(!selectedRole||m.applicationId===selectedRole)&&
      (!term||[m.sender,m.subject,m.body,linked&&label(linked)].join(' ').toLowerCase().includes(term));
  });
  const counts=new Map<string,number>();
  for (const m of matches) counts.set(m.category,(counts.get(m.category)??0)+1);
  const list=matches.filter(m=>!category||m.category===category).sort((a,b)=>b.date.localeCompare(a.date));
  const current=mail.find(m=>m.id===selected);
  const linked=current && byId.get(current.applicationId);
  function back() {
    setSelected('');
    requestAnimationFrame(()=> (opener.current?.isConnected ? opener.current : search.current)?.focus());
  }
  function reset() {
    setRole(''); setCategory(''); setUnread(false); setQuery(''); setSelected('');
  }
  function modify(rows:Message[],note='') {
    setError('');setNotice('');
    try { save(rows); setNotice(note);return true; }
    catch(err){setError(err instanceof Error?err.message:'Could not update inbox.');return false;}
  }
  function edit(m:Message) {
    return modify((mail??[]).map(row=>row.id===m.id?m:row));
  }
  return <section className="app-inbox" aria-label="Application inbox">
    <div className="tr-head">
      <h2>Inbox <small>{mail.length} {mail.length===1?'message':'messages'} · {mail.filter(m=>!m.read).length} unread</small></h2>
      <button className="primary" onClick={()=>{setError('');setNotice('');setImporting(true);}} disabled={mail.length>=MAX_MESSAGES}>
        <Upload size={17}/> Import email
      </button>
    </div>
    <p>Only messages you import appear here. Check the original sender in your email app. A category or link never changes an application’s status.</p>
    {mail.length>=MAX_MESSAGES&&<p role="status">Inbox full. Back up and remove older messages before importing more.</p>}
    {importing&&<ImportMessage close={()=>setImporting(false)} mail={mail} roles={roles} initialRole={selectedRole} add={m=>{
      save([m,...mail]); reset();setNotice('Saved in this browser.');
    }}/>}
    {error&&<p role="alert">{error}</p>}
    {notice&&<p role="status">{notice}</p>}
    {mail.length===0 ? <div className="tr-empty">
      <Inbox size={32}/><h3>No messages yet</h3>
      <p>Import an .eml file or paste an email to link it to a role in Tracker. You can review each message before saving.</p>
    </div> : <>
      <div className="mail-filters">
        <label><Search size={17}/><input type="search" ref={search} aria-label="Search inbox" placeholder="Search messages or roles"
          autoComplete="off" spellCheck={false} value={query} onChange={e=>{setQuery(e.target.value);setSelected('');}}/></label>
        <select aria-label="Filter by application" value={selectedRole} onChange={e=>{setRole(e.target.value);setSelected('');}}>
          <option value="">All applications</option>
          {roles.map(r=><option key={r.id} value={r.id}>{label(r)}</option>)}
        </select>
        <button aria-pressed={unread} onClick={()=>{setUnread(!unread);setSelected('');}}><Mail size={16}/> Unread</button>
      </div>
      <div className={'mail-grid'+(current?' has-message':'')}>
        <div className="mail-folders" role="group" aria-label="Categories">
          {['',...categories].map(value=>(!value||counts.has(value)||category===value)&&
            <button key={value} aria-pressed={category===value} onClick={()=>{setCategory(value);setSelected('');}}>
              {value||'All messages'}<span>{value?counts.get(value)??0:matches.length}</span>
            </button>)}
        </div>
        <div className="mail-list" role="group" aria-label="Messages">
          {!list.length&&<div className="mail-help">No matches <button onClick={reset}>Clear filters</button></div>}
          {list.map(m=>{
            const role=byId.get(m.applicationId);
            return <button key={m.id} className="mail-item" aria-pressed={m.id===selected}
              onClick={e=>{
                if(!m.read&&!edit({...m,read:true}))return;
                opener.current=e.currentTarget;setSelected(m.id);
              }}>
              <span className="mail-meta">{m.read?<MailOpen size={15} aria-label="Read"/>:<Mail size={15} aria-label="Unread"/>}{m.category}</span>
              <strong>{subject(m)}</strong><span>{sender(m)}</span>
              {role&&<span>{label(role)}</span>}
              <small>{stamp(m.date)}</small>
            </button>;
          })}
        </div>
        {!current?<div className="mail-help"><MailOpen size={30}/>Select a message to see its text and linked application.</div>:
          <article ref={detail} className="mail-detail" tabIndex={-1} aria-label="Message">
            <button className="mail-back" onClick={back}><ArrowLeft size={16}/> Back to messages</button>
            <Headers message={current}/>
            <Assign message={current} change={edit} roles={roles}/>
            {linked&&<button className="mail-role" onClick={()=>open(linked.id)}>View application <ArrowUpRight size={16}/></button>}
            <div className="mail-body">{current.body}</div>
            <div className="tr-actions">
              <button onClick={()=>edit({...current,read:!current.read})}>{current.read?'Mark unread':'Mark read'}</button>
              <button onClick={()=>{
                if(confirm('Delete this message from this browser?')&&modify(mail.filter(m=>m.id!==current.id),'Message deleted.'))back();
              }}><Trash2 size={15}/> Delete message</button>
            </div>
          </article>}
      </div>
    </>}
    <details className="mail-files"><summary>Inbox backup and privacy</summary>
      <p>This inbox is shared by users of this browser profile. Backups contain private message text and linked job details. Keep them safe. Restore your Tracker backup first so exact matches can be linked.</p>
      <div className="tr-actions">
        <button onClick={()=>backup(mail,roles)} disabled={!mail.length}><Download size={16}/> Backup inbox</button>
        <label>Restore inbox<input type="file" accept=".json,application/json" onChange={async e=>{
          const file=e.target.files?.[0];e.target.value='';if(!file)return;
          setError('');setNotice('');
          try { if(await restore(file,roles,save)){reset();setNotice('Inbox restored.');} }
          catch (err) {setError(err instanceof Error?err.message:'Could not restore the inbox.');}
        }}/></label>
        <button disabled={!mail.length} onClick={()=>{
          if(confirm('Delete all inbox messages in this browser? Tracked applications will stay.')&&modify([],'Inbox cleared.')) reset();
        }}>Clear inbox</button>
      </div>
    </details>
  </section>;
}
