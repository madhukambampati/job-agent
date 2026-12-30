import React,{useEffect,useState} from 'react';
import {LockKeyhole} from 'lucide-react';
import {oneTapKey,setDevice} from './lib/one-tap.mjs';
import {saveLocal} from './lib/local.mjs';

export const ownerSignIn = import.meta.env.VITE_OWNER_SIGN_IN === 'true';
const pending='careerkit:ownerSignInUntil';
const returnToDraft='careerkit:ownerReturnToDraft';
const failed='Could not verify the site owner. Use the owner’s GitHub account and try again.';

async function auth(step:'start'|'finish') {
  const response=await fetch('/cloud/owner/'+step,{method:'POST',body:'{}',credentials:'same-origin',
    headers:{'content-type':'application/json'},cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
  if(!response.ok) throw new Error(failed);
  return response.json();
}

// The hash is only a routing hint. The Worker checks the one-use browser
// cookie and the GitHub identity. A visitor never sends any profile data.
export function OwnerAccess({disabled=false,keepDraft=false}) {
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [waiting,setWaiting]=useState(false);
  useEffect(()=>{
    if(!ownerSignIn || oneTapKey() || location.pathname!=='/profile/' ||
        !['#owner-verified','#owner-failed'].includes(location.hash)) return;
    const success=location.hash==='#owner-verified';
    history.replaceState(null,'',location.pathname);
    let closeAfter=false;
    try {
      closeAfter=sessionStorage.getItem(returnToDraft)==='1';
      sessionStorage.removeItem(returnToDraft);
      const until=Number(sessionStorage.getItem(pending));
      sessionStorage.removeItem(pending);
      if(!success || !(until>Date.now())) throw new Error(failed);
    } catch { setError(failed);return; }
    setBusy(true);
    void auth('finish').then(({key})=>{
      if(oneTapKey()) return;
      if(typeof key!=='string'||!/^[\w-]{43}$/.test(key)||!setDevice(key)) throw new Error(failed);
      if(closeAfter) window.close();
    }).catch(()=>setError(failed)).finally(()=>setBusy(false));
  },[]);
  if(!ownerSignIn) return null;
  async function begin() {
    if(busy || disabled || oneTapKey()) return;
    setBusy(true);setError('');setWaiting(false);
    let tab:Window|null=null;
    try {
      if(!saveLocal('oneTapKey','')) throw new Error(failed);
      // Keep drafts and the selected File in the current React tree. No
      // cross-window messages, file serialization or redirect with unsaved edits.
      if(keepDraft) {
        tab=window.open('about:blank','_blank');
        if(!tab) {
          setError('Allow a new tab for GitHub sign-in. Your resume and edits are still here.');
          setBusy(false);
          return;
        }
        tab.opener=null;
        tab.sessionStorage.setItem(returnToDraft,'1');
        tab.document.title='Signing in with GitHub…';
      }
      (tab??window).sessionStorage.setItem(pending,String(Date.now()+5*60_000));
      const destination=new URL((await auth('start')).url);
      if(destination.origin!=='https://github.com' || destination.pathname!=='/login/oauth/authorize'
        || destination.username || destination.password) throw new Error(failed);
      if(tab) {
        if(tab.closed) throw new Error(failed);
        tab.location.replace(destination.href);
        setWaiting(true);setBusy(false);
      } else location.assign(destination.href);
    } catch {
      tab?.close();
      setError('Owner sign-in is unavailable. Check your connection and browser storage, then try again.');
      setBusy(false);
    }
  }
  return <section className="panel pf-direct" id="owner" tabIndex={-1}>
    <h2><LockKeyhole size={17}/> Apply directly from Jobs</h2>
    <p>Site owner only. Sign in once on this browser, then save your resume and details in Profile. Tap <b>Apply</b> on a supported Greenhouse or Ashby job to submit.</p>
    <button className="primary" type="button" disabled={busy||disabled} onClick={begin}>{busy?'Verifying owner…':waiting?'Restart GitHub sign-in':'Sign in with GitHub'}</button>
    <p>Use a device you control. Sign-in checks your GitHub ID. It never sends your resume or applies for a job.</p>
    {keepDraft&&!waiting&&<p>GitHub opens in a new tab so your edits stay here.</p>}
    {waiting&&<p role="status">Finish signing in with GitHub in the other tab, then return here. If you closed it, restart sign-in.</p>}
    {error&&<p role="alert">{error}</p>}
  </section>;
}
