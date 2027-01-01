import React,{useState} from 'react';
import {Send} from 'lucide-react';
import {approveForm} from './lib/one-tap.mjs';
import {showAccepted} from './use-tap-results';
import './completed-form.css';

// The answers were read back from the employer's page after it was filled.
// Approving sends only these. The form is filled again and compared first.
export function CompletedForm({record,done}) {
  const [busy,setBusy]=useState(false); const [error,setError]=useState('');
  const filled=record.answers.filter(row=>row.answer), blank=record.answers.filter(row=>!row.answer);
  const until=new Date(record.updated+86_400_000).toLocaleString(undefined,{weekday:'short',hour:'numeric',minute:'2-digit'});
  async function approve(event:React.MouseEvent<HTMLButtonElement>) {
    if(busy || !event.isTrusted || !navigator.userActivation?.isActive || window.top!==window.self || document.visibilityState!=='visible') return;
    setBusy(true);setError('');
    try {showAccepted((await approveForm(record)).job);done();}
    catch(reason) {setError(reason.message);setBusy(false);done();}
  }
  return <div className="completed-form">
    {record.revised&&<p role="alert">The form came out differently after you approved it, so nothing was submitted. Check it again.</p>}
    <p>This is the filled form at {record.company}. It has not been submitted.</p>
    <dl>{filled.map((row,i)=><div key={i}><dt>{row.question}</dt><dd>{row.answer}</dd></div>)}</dl>
    {!!blank.length&&<details><summary>Optional questions left blank ({blank.length})</summary>
      <ul>{blank.map((row,i)=><li key={i}>{row.question}</li>)}</ul></details>}
    {error&&<p role="alert">{error}</p>}
    <button type="button" className="primary" disabled={busy} onClick={approve}><Send size={15}/> {busy?'Approving…':'Approve and submit'}</button>
    <small>Something wrong? Cancel, correct your profile or documents, and apply again. Your private service deletes this form and its files {until}.</small>
  </div>;
}
