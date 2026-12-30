import React,{useEffect,useRef,useState} from 'react';
import {canCheckReceipt,checkReceipt} from './lib/single-delivery.mjs';
import './receipt-check.css';

export type ReceiptItem={id:string,company:string,method?:string};
export type ReceiptSaved=(reference:string)=>void;
export function ReceiptCheck({item,saved}:{item:ReceiptItem,saved:ReceiptSaved}) {
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const active=useRef<AbortController|null>(null);
  useEffect(()=>()=>{active.current?.abort();},[]);
  if (!canCheckReceipt(item)) return item.method==='Employer intake' ?
    <small className="tr-meta">Receipt lookup unavailable here. Try the original tab within 24 hours, or ask the employer to check the attempt ID. Do not submit again.</small> : null;
  async function verify(event:React.MouseEvent<HTMLButtonElement>) {
    if (!event.isTrusted || !navigator.userActivation?.isActive || active.current) return;
    const controller=new AbortController();
    active.current=controller;
    setBusy(true);
    setNotice('');
    try {
      const {reference,stored}=await checkReceipt(item,controller.signal);
      if (controller.signal.aborted) return;
      if (stored) saved(reference);
      else setNotice('Employer receipt '+reference+' verified. Tracker could not save it and still shows Submission unverified. Keep this reference. Check the receipt again in this tab when storage is available. Do not submit again.');
    } catch {
      if (!controller.signal.aborted) setNotice(navigator.onLine===false ?
        'You’re offline. Reconnect and check the receipt in this tab. Do not submit again.' :
        'No matching receipt verified. Check the attempt ID with the employer. Do not submit again.');
    } finally {
      active.current=null;
      setBusy(false);
    }
  }
  return <div className="tr-check">
    <small>Ask {item.company} for this attempt’s receipt. No documents or answers will be sent again.</small>
    <button type="button" disabled={busy} onClick={verify}>{busy?'Checking receipt…':'Check receipt'}</button>
    {notice && <small role="status">{notice}</small>}
  </div>;
}
