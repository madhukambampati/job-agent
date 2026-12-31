import React,{useState} from 'react';
import {Zap} from 'lucide-react';
import {apply,listingFor,saveAnswers,readSetup,readResume} from './lib/one-tap.mjs';
import {recallReview} from './lib/reviewed-send.mjs';
import {syncAuto} from './lib/one-tap-boards.mjs';
import {showAccepted} from './use-tap-results';
import {QuestionFields,answered} from './question-fields';
import {saveEmployerAnswers} from './lib/employer-answers.mjs';
import './one-tap.css';

export function Questions({record,done}) {
  const [current]=useState(()=>JSON.stringify([readSetup(),readResume()]));
  const [values,setValues]=useState<Record<number,any>>({});
  const [error,setError]=useState(''); const [busy,setBusy]=useState(false); const [keep,setKeep]=useState(false);
  async function send(event) {
    event.preventDefault();
    if(busy || !event.nativeEvent.isTrusted || !navigator.userActivation?.isActive || window.top!==window.self ||
       document.visibilityState!=='visible') return;
    const entries=record.questions.map((item,i)=>({question:item.question,answer:values[i]}));
    if(entries.some(item=>!answered(item.answer))) {setError('Answer every question.');return;}
    setBusy(true);setError('');
    try {
      if(!record.reviewedDocuments && current!==JSON.stringify([readSetup(),readResume()])) throw new Error('Your profile, resume or connection changed. Reopen this application and check the selected profile.');
      const reviewed=recallReview(record);
      if(!reviewed && !saveAnswers(entries)) throw new Error('Could not save on this device.');
      const [provider,board]=record.key.split(':');
      if(!reviewed && keep && !saveEmployerAnswers({provider,board},entries)) throw new Error('Could not save on this device.');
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
    <QuestionFields questions={record.questions} values={values} setValues={setValues}/>
    <p>{record.reviewedDocuments?'These answers apply only to this job. We’ll send the files you already reviewed.':'Personal declarations and exceptions apply only to this job. Other answers are saved on this device for reuse.'}</p>
    {!record.reviewedDocuments&&!record.laptop&&<label className="check"><input type="checkbox" checked={keep} onChange={e=>setKeep(e.target.checked)}/>Use all of these answers for other jobs at {record.company} too</label>}
    {error&&<p role="alert">{error}</p>}
    <button className="primary" disabled={busy}><Zap size={15}/> {record.reviewedDocuments?'Approve answers and send':'Save and apply'}</button>
  </form>;
}
