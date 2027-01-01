import React,{useState} from 'react';
import {MessageCircleQuestion} from 'lucide-react';
import {forgetAnswer,readSetup} from './lib/one-tap.mjs';
import {syncAuto} from './lib/one-tap-boards.mjs';

// Answers the owner chose to reuse. They stay on this device until removed.
export function SavedAnswers() {
  const [rows,setRows]=useState(()=>readSetup().answers); const [message,setMessage]=useState('');
  if(!rows.length&&!message) return null;
  const forget=question=>{
    if(!forgetAnswer(question)) {setMessage('Could not save on this device.');return;}
    setRows(readSetup().answers);setMessage('Removed.');
    void syncAuto().catch(reason=>setMessage('Removed here. Auto-apply was not updated. '+reason.message));
  };
  return <section className="ck-panel ot-list"><h2><MessageCircleQuestion size={18}/>Saved answers ({rows.length})</h2>
    <p>Used when an employer asks the same question. To change one, remove it and answer again on the next form.</p>
    {rows.map(({question,answer})=><article key={question}><strong>{question}</strong><span>{[answer].flat().join(', ')}</span>
      <div className="actions"><button type="button" aria-label={'Remove the answer to: '+question} onClick={()=>forget(question)}>Remove</button></div></article>)}
    <p role="status">{message}</p></section>;
}
