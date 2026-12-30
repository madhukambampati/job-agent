import React,{useState} from 'react';
import {Zap} from 'lucide-react';
import {apply,listingFor,saveAnswers,readSetup,readResume} from './lib/one-tap.mjs';
import {recallReview} from './lib/reviewed-send.mjs';
import {syncAuto} from './lib/one-tap-boards.mjs';
import {showAccepted} from './use-tap-results';
import './one-tap.css';

export function Questions({record,done}) {
  const [current]=useState(()=>JSON.stringify([readSetup(),readResume()]));
  const [values,setValues]=useState<Record<number,any>>({});
  const [error,setError]=useState(''); const [busy,setBusy]=useState(false);
  async function send(event) {
    event.preventDefault();
    if(busy || !event.nativeEvent.isTrusted || !navigator.userActivation?.isActive || window.top!==window.self ||
       document.visibilityState!=='visible') return;
    const entries=record.questions.map((item,i)=>({question:item.question,answer:values[i]}));
    if(entries.some(item=>!(Array.isArray(item.answer)?item.answer.length:item.answer?.trim()))) {setError('Answer every question.');return;}
    setBusy(true);setError('');
    try {
      if(!record.reviewedDocuments && current!==JSON.stringify([readSetup(),readResume()])) throw new Error('Your profile, resume or connection changed. Reopen this application and check the selected profile.');
      const reviewed=recallReview(record);
      if(!reviewed && !saveAnswers(entries)) throw new Error('Could not save on this device.');
      const next=await apply(listingFor(record),record.again,entries,reviewed);
      showAccepted(next);
      if(!reviewed) void syncAuto().catch(()=>{});
      done();
    } catch(reason) {setError(reason.message);setBusy(false);}
  }
  if(record.questions.some(item=>item.type==='file')) return <p>This employer needs another file, such as a cover letter. Open the form and apply there.</p>;
  return <form onSubmit={send} className="ot-questions">
    {!record.reviewedDocuments&&<p>Check before sending · {readSetup().person.email} · {readResume()?.name}</p>}
    {record.questions.some(item=>/\b(?:salary|pay|compensation)\b/i.test(item.question)) && readSetup().facts.salary &&
      <p>Your saved expectation is <b>{readSetup().facts.salary}</b>. Check the employer’s range before answering. This answer will not change your saved amount.</p>}
    {record.questions.map((item,i)=>item.type==='many' ? <fieldset key={i}><legend>{item.question}</legend>{item.options.map(option=>
        <label className="check" key={option}><input type="checkbox" checked={(values[i]??[]).includes(option)} onChange={e=>{const now=values[i]??[];setValues({...values,[i]:e.target.checked?[...now,option]:now.filter(x=>x!==option)});}}/>{option}</label>)}</fieldset>
      : <label key={i}>{item.question}{item.options ? <select value={values[i]??''} onChange={e=>setValues({...values,[i]:e.target.value})}><option value="">Choose</option>{item.options.map(option=><option key={option}>{option}</option>)}</select>
        : item.type==='long' ? <textarea rows={4} maxLength={5000} value={values[i]??''} onChange={e=>setValues({...values,[i]:e.target.value})}/>
        : <input maxLength={2000} value={values[i]??''} onChange={e=>setValues({...values,[i]:e.target.value})}/>}</label>)}
    <p>Review all answers before sending. Personal declarations and exceptions to your saved preferences apply only to this job. {record.reviewedDocuments?'These answers are for this application only. We’ll reuse the exact reviewed files in this tab.':'Other exact answers are saved on this device for reuse.'}</p>
    {error&&<p role="alert">{error}</p>}
    <button className="primary" disabled={busy}><Zap size={15}/> {record.reviewedDocuments?'Approve answers and send':'Save and apply'}</button>
  </form>;
}
