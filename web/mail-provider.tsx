import React,{useEffect,useRef,useState} from 'react';
import {Mail} from 'lucide-react';
import {mailConfig,authorizeEndpoint,messages} from './lib/mail-provider.mjs';

type Props={
  disabled:boolean,
  onBusy?:(active:boolean)=>void,
  onMessages:(items:{source:string,raw:Uint8Array|string}[],note:string)=>Promise<void>,
};
type Popup=Window & {takeMailResponse?:(state:string)=>string};

export function MailSource(props:Props) {
  const config=mailConfig(import.meta.env.VITE_CAREERKIT_OUTLOOK_CLIENT_ID,import.meta.env.CAREERKIT_SITE,location.origin);
  return <section className="mail-source">
    <h3><Mail size={18}/> Outlook</h3>
    {config && window.top===window.self && window.isSecureContext && typeof Worker==='function' && navigator.userActivation &&
       typeof AbortSignal.timeout==='function' ?
      <Outlook {...props} client={config.client} redirect={config.redirect}/> :
      <p>Outlook access is unavailable on this site or browser. Choose exported .eml files instead.</p>}
  </section>;
}

function Outlook({disabled,onMessages,onBusy,client,redirect}:Props & {client:string,redirect:string}) {
  const [email,setEmail]=useState('');
  const [folder,setFolder]=useState('inbox');
  const [days,setDays]=useState(1);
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
    const popup:Popup|null=window.open('about:blank','_blank','popup,width=530,height=730');
    if (!popup) {setStatus('Allow a pop-up for Microsoft sign-in or choose .eml files.');return;}
    let worker:Worker|undefined;
    let poll:number|undefined, timeout:number|undefined;
    const finish=(message:string)=>{
      if (cancel.current!==stop) return;
      cancel.current=null;
      clearInterval(poll);clearTimeout(timeout);
      worker?.terminate();
      try {popup.close();} catch { /* Cross-origin isolation can detach a popup. */ }
      setStatus(message);setBusy(false);setConsent(false);onBusy?.(false);
    };
    const stop=()=>finish('Outlook read cancelled.');
    cancel.current=stop;
    setBusy(true);onBusy?.(true);setStatus('Opening Microsoft sign-in…');
    const expire=()=>finish(messages.timeout);
    timeout=window.setTimeout(expire,180000);
    let phase='initial';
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
              clearInterval(poll);clearTimeout(timeout);
              popup.close();
              phase='reading';
              timeout=window.setTimeout(expire,90000);
              setStatus('Checking your account and reading recent Outlook mail…');
              worker?.postMessage(response);
            } catch { /* Sign-in is still on a different origin. */ }
          },300);
          return;
        }
        if (phase!=='reading' || !Array.isArray(data.items)) {finish(messages.invalid);return;}
        const note=['Outlook',data.skipped ? data.skipped+' oversized or empty messages skipped.' : '',
          data.more ? 'Only the latest ten were checked. Import files to review older messages.' : '',
          !data.items.length?'No readable messages in this selection.':''].filter(Boolean).join(' · ');
        setEmail('');
        finish(note);
        void onMessages(data.items,note).catch(()=>setStatus('Could not preview Outlook messages.'));
      };
      worker.postMessage({email:email.trim(),folder,days,consent});
    } catch {finish(messages.network);}
  }

  return <>
    <p>Microsoft grants read access to your whole mailbox (Mail.Read) and basic profile (User.Read) to verify your account. This one-time read checks up to ten recent messages in the selected folder, including unrelated mail. Attachment bytes may arrive with the email and are discarded.</p>
    <p>No sending or background access. Review the text before saving it locally. Microsoft can remember your permission until you revoke it.</p>
    <fieldset disabled={busy||disabled}>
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
      <label className="mail-choose"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>
        Allow this read through Microsoft</label>
      <button type="button" disabled={!consent||!email.trim()} onClick={read}>Read Outlook once</button>
    </fieldset>
    {busy && <button type="button" onClick={()=>cancel.current?.()}>Cancel Outlook read</button>}
    {status && <p role="status">{status}</p>}
  </>;
}
