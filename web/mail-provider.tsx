import React,{useEffect,useRef,useState} from 'react';
import {Mail} from 'lucide-react';
import {mailConfig,authorizeEndpoint,mailReadMs,messages} from './lib/mail-provider.mjs';
import type {Message} from './inbox';

type Props={
  disabled:boolean,
  onBusy?:(active:boolean)=>void,
  onMessages:(items:Message[],note:string)=>Promise<void>,
};
type Header={subject:string,sender:string,date:string};
type Popup=Window & {takeMailResponse?:(state:string)=>string};

export function MailSource(props:Props) {
  const config=mailConfig(import.meta.env.VITE_CAREERKIT_OUTLOOK_CLIENT_ID,import.meta.env.CAREERKIT_SITE,location.origin);
  return <section className="mail-source">
    <h3><Mail size={18}/> Outlook</h3>
    {!config ?
      <p>Outlook sign-in is disabled for this site. Save the original message as an .eml file in your mail app, then choose it above to review and link it here.</p> :
      window.top===window.self && window.isSecureContext && typeof Worker==='function' && navigator.userActivation &&
       typeof AbortSignal!=='undefined' && typeof AbortSignal.timeout==='function' && !!window.crypto?.subtle ?
      <Outlook {...props} client={config.client} redirect={config.redirect}/> :
      <p>Open this site in a secure, stand-alone browser tab to use Outlook. You can always choose exported .eml files above.</p>}
  </section>;
}

function Outlook({disabled,onMessages,onBusy,client,redirect}:Props & {client:string,redirect:string}) {
  const [email,setEmail]=useState('');
  const [folder,setFolder]=useState('inbox');
  const [days,setDays]=useState(1);
  const [count,setCount]=useState(10);
  const [headers,setHeaders]=useState<Header[]>([]);
  const [checked,setChecked]=useState<number[]>([]);
  const readSelection=useRef<null|((indexes:number[])=>void)>(null);
  const [consent,setConsent]=useState(false);
  const [status,setStatus]=useState('');
  const [busy,setBusy]=useState(false);
  const cancel=useRef<null|(()=>void)>(null);
  useEffect(()=>{
    const stop=()=>cancel.current?.();
    window.addEventListener('pagehide',stop);
    return ()=>{window.removeEventListener('pagehide',stop);stop();};
  },[]);

  function read(event:React.MouseEvent<HTMLButtonElement>) {
    if (busy || disabled || cancel.current || !event.isTrusted || !navigator.userActivation?.isActive ||
      !consent || !email.trim() || document.visibilityState!=='visible') return;
    let popup:Popup|null=null;
    try {popup=window.open('about:blank','_blank','popup,width=530,height=730');}
    catch { /* The browser may refuse a new window. */ }
    if (!popup) {
      setEmail('');setConsent(false);
      setStatus('Allow a pop-up for Microsoft sign-in or choose .eml files.');
      return;
    }
    let worker:Worker|undefined;
    let poll:number|undefined, timeout:number|undefined;
    const finish=(message:string)=>{
      if (cancel.current!==stop) return;
      cancel.current=null;
      readSelection.current=null;setHeaders([]);setChecked([]);
      clearInterval(poll);clearTimeout(timeout);
      worker?.terminate();
      try {popup.close();} catch { /* Cross-origin isolation can detach a popup. */ }
      setStatus(message);setBusy(false);setConsent(false);setEmail('');onBusy?.(false);
    };
    const stop=()=>finish('Outlook read cancelled.');
    cancel.current=stop;
    setBusy(true);onBusy?.(true);setStatus('Opening Microsoft sign-in…');
    const expire=()=>finish(messages.timeout);
    timeout=window.setTimeout(expire,180000);
    let phase='initial',startedAt=0;
    const startRead=()=>{
      clearTimeout(timeout);
      startedAt=Date.now();
      timeout=window.setTimeout(expire,mailReadMs);
    };
    try {
      // Retain this one WindowProxy, but give no site an opener. A callback
      // in another tab cannot reach the in-memory state or verifier.
      popup.opener=null;
      if (popup.opener) throw Error();
      worker=new Worker(new URL('./lib/mail-provider-worker.mjs',import.meta.url),{type:'module'});
      worker.onerror=err=>{err.preventDefault();finish(messages.network);};
      worker.onmessageerror=()=>finish(messages.invalid);
      worker.onmessage=({data})=>{
        if (cancel.current!==stop) return;
        if (phase==='listing' || phase==='reading') {
          const elapsed=Date.now()-startedAt;
          if (elapsed<0 || elapsed>=mailReadMs) {expire();return;}
        }
        if (data.error) {finish(messages[data.error as keyof typeof messages]??messages.network);return;}
        if (phase==='initial' && typeof data.url==='string' && data.url.startsWith(authorizeEndpoint+'?')) {
          const url=new URL(data.url), state=url.searchParams.get('state');
          if (!state || !/^[\w-]{43}$/.test(state) || url.searchParams.get('client_id')!==client ||
              url.searchParams.get('redirect_uri')!==redirect) {finish(messages.state);return;}
          phase='login';
          try {popup.location.replace(url.href);} catch {finish(messages.state);return;}
          setStatus('Choose the expected account in Microsoft sign-in.');
          poll=window.setInterval(()=>{
            if (popup.closed) {finish(messages.denied);return;}
            try {
              // Each cross-origin read fails until the exact popup returns.
              if (popup.location.href!==redirect || !popup.takeMailResponse) return;
              const response=popup.takeMailResponse(state);
              if (!response) {finish(messages.state);return;}
              clearInterval(poll);
              popup.close();
              phase='listing';
              startRead();
              setStatus('Checking your account and listing recent Outlook headers…');
              worker?.postMessage({fragment:response,startedAt});
            } catch { /* Sign-in is still on a different origin. */ }
          },300);
          return;
        }
        if (phase==='listing' && Array.isArray(data.previews) && data.previews.length<=count) {
          clearTimeout(timeout);
          const more=(data.skipped?' Skipped '+data.skipped+' headers without a usable sender or message ID.':'')+
            (data.more?' More may be available. Increase the header limit or use exported files.':'');
          if(!data.previews.length) {finish('No headers in this selection.'+more);return;}
          phase='choosing';
          setHeaders(data.previews);
          setStatus('Choose up to 10 messages to read in the next three minutes. No message bodies fetched yet.'+more);
          timeout=window.setTimeout(expire,180000);
          readSelection.current=indexes=>{
            if(phase!=='choosing'||cancel.current!==stop)return;
            phase='reading';readSelection.current=null;
            startRead();
            setHeaders([]);setChecked([]);setStatus('Reading the selected Outlook messages…');
            worker?.postMessage({indexes,startedAt});
          };
          return;
        }
        if (phase!=='reading' || !Array.isArray(data.items)) {finish(messages.invalid);return;}
        const note=['Outlook',data.skipped ? data.skipped+' skipped. A message changed, was unavailable, too large, unreadable or marked as a draft.' : '',
          !data.items.length?'No readable messages in this selection.':''].filter(Boolean).join(' · ');
        finish('');
        void onMessages(data.items,note).catch(()=>setStatus('Could not preview Outlook messages.'));
      };
      worker.postMessage({email:email.trim(),folder,days,count,consent});
    } catch {finish(messages.network);}
  }

  return <>
    <p>Microsoft grants read access to your whole mailbox (Mail.Read) and basic profile (User.Read) to verify your account. First we list recent subjects, senders and dates in one folder. The browser checks message IDs before showing selected text. This can include unrelated mail. Only the messages you pick are downloaded for review. Your browser discards attachments before showing you the text.</p>
    <p>No sending or background access. Review the text before saving it locally. Microsoft can remember your permission until you revoke it.</p>
    <fieldset hidden={busy} disabled={busy||disabled}>
      <label>Expected Microsoft email
        <input type="email" autoComplete="off" spellCheck={false} maxLength={254} value={email}
          onChange={e=>{setEmail(e.target.value);setConsent(false);}}/>
      </label>
      <div className="mail-assign">
        <label>Outlook folder<select value={folder} onChange={e=>{setFolder(e.target.value);setConsent(false);}}>
          <option value="inbox">Inbox</option><option value="archive">Archive</option>
        </select></label>
        <label>Read messages received<select value={days} onChange={e=>{setDays(Number(e.target.value));setConsent(false);}}>
          <option value={1}>Last 24 hours</option><option value={3}>Last 3 days</option><option value={7}>Last 7 days</option>
        </select></label>
      </div>
      <label>Headers to list
        <select value={count} onChange={e=>{setCount(Number(e.target.value));setConsent(false);}}>
          {[10,20,30].map(n=><option key={n} value={n}>Up to {n} newest</option>)}
        </select>
      </label>
      <label className="mail-choose"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>
        Allow this read through Microsoft</label>
      <button type="button" disabled={!consent||!email.trim()} onClick={read}>Read Outlook once</button>
    </fieldset>
    {status && <p role="status">{status}</p>}
    {headers.length>0&&<>
      <div className="mail-headers" role="group" aria-label="Recent Outlook headers">
        {headers.map((row,index)=>{
          const included=checked.includes(index);
          return <label key={index} className="mail-choose">
            <input type="checkbox" checked={included} disabled={!included&&checked.length===10}
              onChange={()=>setChecked(included?checked.filter(i=>i!==index):[...checked,index])}/>
            <span>{row.subject||'(No subject)'}<small>{row.sender||'Sender unavailable'} · {new Date(row.date).toLocaleString()}</small></span>
          </label>;
        })}
      </div>
      <button className="primary" type="button" disabled={!checked.length||disabled} onClick={event=>{
        if(event.isTrusted&&navigator.userActivation?.isActive&&document.visibilityState==='visible')
          readSelection.current?.(checked);
      }}>Read selected ({checked.length})</button>
    </>}
    {busy && <button type="button" onClick={()=>cancel.current?.()}>Cancel Outlook read</button>}
  </>;
}
