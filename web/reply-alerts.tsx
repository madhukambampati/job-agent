import React,{useEffect,useState} from 'react';
import {ArrowUpRight,BellRing,Copy} from 'lucide-react';
import source from './assets/gmail/replies.gs.txt?raw';
import {appliedCompanies,doneReply,manifest,readReplies,replyKey,replyScript,stopReplies} from './lib/replies.mjs';
import {oneTapKey,watchDevice} from './lib/one-tap.mjs';
import {readLocal} from './lib/local.mjs';
import './reply-alerts.css';

type Reply={id:string,company:string,kind:string,at:number};
const gmailSearch=(reply:Reply)=>'https://mail.google.com/mail/#search/'+encodeURIComponent('"'+reply.company+'" newer_than:14d');

// Employer replies the owner's Gmail script found. The kind is a guess.
export function Replies() {
  const [state,setState]=useState<{on:boolean,checked:number,replies:Reply[]}|null>(null);
  const [error,setError]=useState('');
  useEffect(()=>{
    const stop=new AbortController();
    readReplies(stop.signal).then(setState,()=>{});
    return ()=>stop.abort();
  },[]);
  if(!state) return null;
  if(!state.on) return <p className="notice"><a href="#settings">Get an alert when an employer replies</a></p>;
  const done=(id:string)=>doneReply(id).then(()=>setState({...state,replies:state.replies.filter(row=>row.id!==id)}),reason=>setError(reason.message));
  return <section className="ck-panel ot-list" id="replies"><h2><BellRing size={18}/>Employer replies{state.replies.length?' ('+state.replies.length+')':''}</h2>
    {!state.replies.length&&<p>No replies yet.</p>}
    {state.replies.map(row=><article key={row.id}><strong>{row.kind==='Rejection'?'Not selected':row.kind==='Verification'?'Code or email check waiting':row.kind} · {row.company}</strong>
      <span>{new Date(row.at).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</span>
      <div className="actions"><a href={gmailSearch(row)} target="_blank" rel="noopener noreferrer">Open in Gmail</a><button onClick={()=>void done(row.id)}>Done</button></div></article>)}
    <p>{state.checked?'Gmail last checked '+new Date(state.checked).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+'. ':'Waiting for the first Gmail check. '}The type is a guess from the wording. Read the message before you act.</p>
    {error&&<p role="alert">{error}</p>}
  </section>;
}

export default function ReplySetup() {
  const connected=React.useSyncExternalStore(watchDevice,oneTapKey);
  const [link,setLink]=useState(true); const [message,setMessage]=useState('');
  const copy=async(text:string|Promise<string>,done:string)=>{
    try{await navigator.clipboard.writeText(await text);setMessage(done);}
    catch(reason){setMessage(reason instanceof Error&&reason.name!=='NotAllowedError'?reason.message:'Could not copy. Allow clipboard access and try again.');}
  };
  const script=async()=>{
    const key=connected&&link?await replyKey():'';
    return replyScript(source,{site:location.origin,key,companies:appliedCompanies(readLocal('tracker',[]))});
  };
  return <section className="reply-alerts" id="reply-alerts"><h2><BellRing size={18}/>Reply alerts from Gmail</h2>
    <p>Get an email when an employer you applied to replies, asks for an interview or sends an offer. It checks about every 15 minutes, even when your phone is off.</p>
    <p>{connected&&link?'Possible receipt emails prompt a check in Gmail. They cannot confirm a specific application.':'Alerts stay in Gmail and do not update Tracker.'} Codes stay in Gmail. Only “a code is waiting” is reported.</p>
    <p>It is a small script in your own Google account. It can read Gmail and send you the alert. It cannot delete or change mail. {connected&&link?'Your private service receives only the company, the type and the time.':'Nothing is sent to this site.'}</p>
    <details><summary>Set it up (about 5 minutes, on a computer)</summary>
      <ol>
        <li><a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener noreferrer">Open a new Google script <ArrowUpRight size={14} aria-hidden/></a> and sign in with the Gmail you use for applications.</li>
        <li>{!!connected&&<label className="check"><input type="checkbox" checked={link} onChange={e=>setLink(e.target.checked)}/>Also show replies here in Applications</label>}
          <button onClick={()=>void copy(script(),'Script copied. Paste it over everything in Code.gs.')}><Copy size={15}/> Copy the script</button> Replace everything in <b>Code.gs</b> with it.</li>
        <li>Open <b>Project Settings</b> (the gear) and tick <b>Show "appsscript.json" manifest file in editor</b>. Go back to the editor and open <b>appsscript.json</b>. <button onClick={()=>void copy(manifest,'Permissions copied. Paste them over everything in appsscript.json.')}><Copy size={15}/> Copy the permissions</button> Replace everything in it.</li>
        <li>Save. Open <b>Code.gs</b>, choose <b>start</b> at the top and press <b>Run</b>.</li>
        <li>Allow access. Google says the app is not verified because the script is your own. Choose <b>Advanced</b>, then <b>Go to Untitled project</b>.</li>
      </ol>
      <p>{connected&&link?'Keep the script private. It holds a key that can only read the names of companies you applied to and report replies. Copying it again ends the old key.':'Copy the script again when you have applied to new companies.'} To stop, run <b>stop</b> in the script.</p>
    </details>
    {!!connected&&<button onClick={()=>{if(confirm('Disconnect Gmail alerts and delete the replies shown here?'))stopReplies().then(()=>setMessage('Disconnected. Run "stop" in the script to end the email alerts too.'),reason=>setMessage(reason.message));}}>Disconnect from this site</button>}
    <p role="status">{message}</p>
  </section>;
}
