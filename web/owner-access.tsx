import React,{useEffect,useState} from 'react';
import {LockKeyhole} from 'lucide-react';
import {oneTapKey,setDevice} from './lib/one-tap.mjs';
import {saveLocal} from './lib/local.mjs';

export const ownerSignIn = import.meta.env.VITE_OWNER_SIGN_IN === 'true';
const pending='careerkit:ownerSignInUntil';
const failed='Could not verify the site owner. Use the owner’s GitHub account and try again.';

async function auth(step:'start'|'finish') {
  const response=await fetch('/cloud/owner/'+step,{method:'POST',body:'{}',credentials:'same-origin',
    headers:{'content-type':'application/json'},cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
  if(!response.ok) throw new Error(failed);
  return response.json();
}

// The hash is only a routing hint. The Worker checks the one-use browser
// cookie and the GitHub identity. A visitor never sends any profile data.
export function OwnerAccess({disabled=false}) {
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    if(!ownerSignIn || oneTapKey() || location.pathname!=='/profile/' ||
        !['#owner-verified','#owner-failed'].includes(location.hash)) return;
    const success=location.hash==='#owner-verified';
    history.replaceState(null,'',location.pathname);
    try {
      const until=Number(sessionStorage.getItem(pending));
      sessionStorage.removeItem(pending);
      if(!success || !(until>Date.now())) throw new Error(failed);
    } catch { setError(failed);return; }
    setBusy(true);
    void auth('finish').then(({key})=>{
      if(oneTapKey()) return;
      if(typeof key!=='string'||!/^[\w-]{43}$/.test(key)||!setDevice(key)) throw new Error(failed);
    }).catch(()=>setError(failed)).finally(()=>setBusy(false));
  },[]);
  if(!ownerSignIn) return null;
  async function begin() {
    if(busy || disabled || oneTapKey()) return;
    setBusy(true);setError('');
    try {
      if(!saveLocal('oneTapKey','')) throw new Error(failed);
      sessionStorage.setItem(pending,String(Date.now()+5*60_000));
      const destination=new URL((await auth('start')).url);
      if(destination.origin!=='https://github.com' || destination.pathname!=='/login/oauth/authorize'
        || destination.username || destination.password) throw new Error(failed);
      location.assign(destination.href);
    } catch { setError('Owner sign-in is unavailable. Check your connection and browser storage, then try again.');setBusy(false); }
  }
  return <details className="panel pf-section" id="owner" tabIndex={-1} open={busy||!!error||location.hash==='#owner'}>
    <summary><LockKeyhole size={17}/> Site owner · Apply directly from Jobs</summary>
    <p>Verify this browser once with GitHub to access private applications. Only use a device you control. Only your GitHub account ID is checked. Your resume and answers stay here.</p>
    {disabled&&<p>Save your profile edits before leaving this page.</p>}
    <button type="button" disabled={busy||disabled} onClick={begin}>{busy?'Verifying owner…':'Verify with GitHub'}</button>
    {error&&<p role="alert">{error}</p>}
  </details>;
}
