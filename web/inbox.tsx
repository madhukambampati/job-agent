import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Download, FolderOpen, RefreshCw, Inbox, Mail, MailOpen, Search, Trash2, Upload, X } from 'lucide-react';
import { categories, MAX_MESSAGE_BYTES, MAX_MESSAGES, parseEmail, validateInbox } from './lib/inbox.mjs';
import { MailSource } from './mail-provider';
import { reviewedImport, reviewProviderMessages, scanMessages, suggestLink } from './lib/inbox-folder.mjs';
import { download, readLocal, saveLocal } from './lib/local.mjs';
import './inbox.css';
const ReplySetup=React.lazy(()=>import('./reply-alerts'));

export type Message = {
  id:string, sender:string, subject:string, body:string, date:string, category:string, read:boolean, applicationId:string,
};
type Role = {id:string, title:string, company:string, country:string, url:string, receipt?:string};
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

type Folder = {name:string,values:()=>AsyncIterable<FileSystemHandle>};
type Session = {folder:Folder};
type Candidate = {message:Message,selected:boolean,suggestion:{id:string,reason:string}|null};

function SyncMessages({mail,roles,session,connect,close,save}:{
  mail:Message[],roles:Role[],session?:Session,connect:(s?:Session)=>void,
  close:()=>void,save:(rows:Message[],count:number)=>void,
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const abort=useRef<AbortController|null>(null);
  const [busy,setBusy]=useState(false);
  const [network,setNetwork]=useState(false);
  const [status,setStatus]=useState('');
  const [error,setError]=useState('');
  const [items,setItems]=useState<Candidate[]>([]);
  const [reviewRoles,setReviewRoles]=useState<Role[]>([]);
  const [index,setIndex]=useState(0);
  const current=items[index];
  const chosen=items.filter(item=>item.selected);
  const picker=window as Window & {showDirectoryPicker?:(options:{mode:'read'})=>Promise<Folder>};
  useEffect(()=>{
    dialog.current?.showModal();
    return ()=>abort.current?.abort();
  },[]);
  useEffect(()=>{if(dialog.current)dialog.current.scrollTop=0;},[current?.message.id]);
  async function scan({files,previous,provider,note=''}:{
    files?:File[],previous?:Session,provider?:Message[],note?:string,
  }={}) {
    if(!dialog.current?.open||abort.current||current)return;
    const controller=abort.current=new AbortController();
    const signal=controller.signal;
    setError('');setStatus('');setBusy(true);
    try {
      const folder=files||provider?undefined:previous?.folder??await picker.showDirectoryPicker?.({mode:'read'});
      signal.throwIfAborted();
      const source=folder?folder.values():files?.map(item=>({kind:'file',name:item.name,getFile:()=>item}));
      if(!provider&&!source)throw Error();
      const {messages,skipped,duplicates,limited}=provider?reviewProviderMessages(provider,mail):
        await scanMessages(source,mail,{signal});
      signal.throwIfAborted();
      if(folder)connect({folder});
      setIndex(0);
      setReviewRoles(roles);
      setItems(messages.map((message:Message)=>{
        const suggestion=suggestLink(message,roles);
        return {message:{...message,applicationId:suggestion?.id??''},selected:false,suggestion};
      }));
      setStatus([
        note,messages.length?messages.length+' new for review.':'No new messages.',
        duplicates?duplicates+' already in Inbox or repeated.':'',
        skipped?skipped+' too large or unreadable.':'',
        limited?'Scan limit reached. Use smaller batches to review the rest.':'',
      ].filter(Boolean).join(' '));
    } catch(err) {
      if(signal.aborted)return;
      if(err instanceof DOMException&&err.name==='AbortError')setStatus('Selection cancelled.');
      else setError('Could not read these messages. Check read access or try Import email.');
    } finally {
      abort.current=null;
      if(!signal.aborted)setBusy(false);
    }
  }
  function update(patch:Partial<Candidate>) {
    setItems(items.map((item,i)=>i===index?{...item,...patch}:item));
    setError('');
  }
  function submit(){
    try{
      const rows=reviewedImport(chosen.map(item=>item.message),mail,reviewRoles,readLocal('tracker',[]));
      save(rows,chosen.length);
      dialog.current?.close();
    }catch(err){setError(err instanceof Error?err.message:'Could not save messages.');}
  }
  return <dialog className="mail-import mail-sync" ref={dialog} aria-labelledby="mail-sync-title" onClose={close}>
    <div className="tr-head">
      <h2 id="mail-sync-title">{current?'Review messages':'Sync messages'}</h2>
      <button aria-label="Close sync" onClick={()=>dialog.current?.close()}><X size={18}/></button>
    </div>
    <p>Only selected messages are saved in this browser. Check the text for sensitive details. Suggested links and categories never change Tracker status.</p>
    {(status||busy)&&<p role="status">{busy?'Reading message text…':status}</p>}
    <div hidden={!!current}>
      <section className="mail-source">
        <h3><FolderOpen size={18}/> Local email folder</h3>
        <p>Use a folder of exported .eml files. Scans are read-only, skip subfolders and run only when you ask. Attachments are ignored. No mail is uploaded.</p>
        {session&&<p>Selected folder · <strong>{session.folder.name}</strong></p>}
        <div className="tr-actions">
          {session&&<button className="primary" disabled={busy||network} onClick={()=>void scan({previous:session})}>
            <RefreshCw size={16}/> Scan again
          </button>}
          {picker.showDirectoryPicker&&<button disabled={busy||network} className={session?'':'primary'} onClick={()=>void scan()}>
            {session?'Change folder':'Choose folder'}
          </button>}
          {session&&<button disabled={busy||network} onClick={()=>{connect();setStatus('Folder disconnected.');setError('');}}>Disconnect folder</button>}
        </div>
        {picker.showDirectoryPicker?<small>The app forgets the folder when you leave Inbox. Your browser may remember access in site settings.</small>:
          <p>Folder access is unavailable here. Select multiple files each time or use Import email for one message.</p>}
        <label>Choose .eml files
          <input type="file" multiple disabled={busy||network} accept=".eml,message/rfc822" onChange={event=>{
            const files=Array.from(event.target.files??[]);
            event.target.value='';if(files.length)void scan({files});
          }}/>
        </label>
        <small>Up to 1 MiB per message. Each scan checks 500 folder entries and reads up to 100 files or 10 MiB.</small>
      </section>
      <MailSource disabled={busy||!!current} onBusy={setNetwork} onMessages={(provider,note)=>scan({provider,note})}/>
    </div>
    {current&&<>
      <label>Message to review
        <select value={index} onChange={e=>setIndex(Number(e.target.value))}>
          {items.map(({message,selected},i)=><option key={message.id} value={i}>{selected?'✓ ':''}{i+1} · {subject(message)}</option>)}
        </select>
      </label>
      <Headers message={current.message}/>
      <Assign message={current.message} roles={reviewRoles} change={message=>update({message})}/>
      {current.suggestion&&current.suggestion.id===current.message.applicationId&&
        <small>Suggested link · {current.suggestion.reason} Verify before saving.</small>}
      <div className="mail-body" key={current.message.id} tabIndex={0}>{current.message.body}</div>
      <label className="mail-choose"><input type="checkbox" checked={current.selected}
        onChange={e=>update({selected:e.target.checked})}/> Include this message</label>
      <div className="tr-actions">
        <button disabled={index===0} onClick={()=>setIndex(index-1)}>Previous</button>
        <button disabled={index===items.length-1} onClick={()=>setIndex(index+1)}>Next message</button>
        <button disabled={!chosen.length} onClick={submit} className="primary">Save selected ({chosen.length})</button>
      </div>
      <small>Closing discards unsaved previews. Attachments are ignored. Links and common verification codes are masked.</small>
    </>}
    {!!error&&<p role="alert">{error}</p>}
  </dialog>;
}

function ImportMessage({close,add,mail,roles}:{
  close:()=>void,add:(m:Message)=>void,mail:Message[],roles:Role[],
}) {
  const ref=useRef<HTMLDialogElement>(null);
  const [text,setText]=useState('');
  const [busy,setBusy]=useState(false);
  const [preview,setPreview]=useState<Message>();
  const [reviewRoles,setReviewRoles]=useState<Role[]>([]);
  const [error,setError]=useState('');
  useEffect(()=>{ref.current?.showModal();},[]);
  async function read(file?:File) {
    setBusy(true);setError('');
    try {
      if (file && file.size>MAX_MESSAGE_BYTES) throw new Error('Choose a message up to 1 MiB.');
      const parsed=await parseEmail(file?new Uint8Array(await file.arrayBuffer()):text);
      if (mail.some(m=>m.id===parsed.id)) throw new Error('That message is already in your inbox.');
      setReviewRoles(roles);
      // An active Inbox filter is only a view. It cannot establish a link.
      setPreview({...parsed,applicationId:suggestLink(parsed,roles)?.id??''});
      setText('');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not read this email.'); }
    finally { setBusy(false); }
  }
  function submit() {
    if (!preview) return;
    try {
      if (mail.some(m=>m.id===preview.id)) throw new Error('That message is already in your inbox.');
      reviewedImport([preview],mail,reviewRoles,readLocal('tracker',[]));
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
      <Assign message={preview} roles={reviewRoles} change={setPreview}/>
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

export default function ApplicationInbox({store,roles,initialRole,recruiterReplies=false,open}:{
  store:ReturnType<typeof useInbox>, roles:Role[], initialRole:string, recruiterReplies?:boolean, open:(id:string)=>void,
}) {
  const {mail,save}=store;
  const [importing,setImporting]=useState(false);
  const [syncing,setSyncing]=useState(false);
  const [session,connect]=useState<Session>();
  const [selected,setSelected]=useState('');
  const [category,setCategory]=useState(recruiterReplies?'Recruiter':'');
  const [query,setQuery]=useState('');
  const [role,setRole]=useState(initialRole);
  const [unread,setUnread]=useState(recruiterReplies);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const detail=useRef<HTMLElement>(null);
  const opener=useRef<HTMLButtonElement|null>(null);
  const search=useRef<HTMLInputElement>(null);
  useEffect(()=>{if(selected)detail.current?.focus();},[selected]);
  useEffect(()=>{
    const discard=()=>{
      setSyncing(false); setImporting(false); connect(undefined); reset();
      setNotice(''); setError('');
    };
    const cleared=(event:StorageEvent)=>{
      if(event.key===null || event.key==='careerkit:reset' ||
        event.key==='careerkit:inbox' && (!event.newValue || event.newValue==='[]')) discard();
    };
    window.addEventListener('storage',cleared);
    window.addEventListener('pagehide',discard);
    return ()=>{
      window.removeEventListener('storage',cleared);
      window.removeEventListener('pagehide',discard);
    };
  },[]);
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
      <div className="tr-actions">
        <button onClick={()=>{setError('');setNotice('');setImporting(true);}} disabled={mail.length>=MAX_MESSAGES}>
          <Upload size={17}/> Import email
        </button>
        <button className="primary" onClick={()=>{setError('');setNotice('');setSyncing(true);}} disabled={mail.length>=MAX_MESSAGES}>
          <RefreshCw size={17}/> Sync messages
        </button>
      </div>
    </div>
    <p>Import or sync messages when you choose. Check the original sender in your email app. A category or link never changes an application’s status.</p>
    {mail.length>=MAX_MESSAGES&&<p role="status">Inbox full. Back up and remove older messages before importing more.</p>}
    {syncing&&<SyncMessages mail={mail} roles={roles} session={session} connect={connect} close={()=>setSyncing(false)} save={(rows,count)=>{
      save(rows);reset();setNotice('Saved '+count+(count===1?' message':' messages')+' in this browser.');
    }}/>}
    {importing&&<ImportMessage close={()=>setImporting(false)} mail={mail} roles={roles} add={m=>{
      save([m,...mail]); reset();setNotice('Saved in this browser.');
    }}/>}
    {error&&<p role="alert">{error}</p>}
    {notice&&<p role="status">{notice}</p>}
    {mail.length===0 ? <div className="tr-empty">
      <Inbox size={32}/><h3>No messages yet</h3>
      <p>Sync job emails or import one message. Review the suggested category and link each message to an application.</p>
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
    <React.Suspense fallback={null}><ReplySetup/></React.Suspense>
    <details className="mail-files"><summary>Inbox backup and privacy</summary>
      <p>This inbox is shared by users of this browser profile. Backups contain private message text and linked job details. Keep them safe. Restore your Tracker backup first so exact matches can be linked.</p>
      <div className="tr-actions">
        <button onClick={()=>backup(mail,roles)} disabled={!mail.length}><Download size={16}/> Backup inbox</button>
        <label>Restore inbox<input type="file" accept=".json,application/json" onChange={async e=>{
          const file=e.target.files?.[0];e.target.value='';if(!file)return;
          setError('');setNotice('');
          try { if(await restore(file,roles,save)){connect(undefined);reset();setNotice('Inbox restored.');} }
          catch (err) {setError(err instanceof Error?err.message:'Could not restore the inbox.');}
        }}/></label>
        <button disabled={!mail.length} onClick={()=>{
          if(confirm('Delete all inbox messages in this browser? Tracked applications will stay.')&&modify([],'Inbox cleared.')) {connect(undefined);reset();}
        }}>Clear inbox</button>
      </div>
    </details>
  </section>;
}
