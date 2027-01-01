import React,{useState} from 'react';
import {Zap} from 'lucide-react';
import {answerForm,apply,listingFor,rememberable,saveAnswers,readSetup,readResume} from './lib/one-tap.mjs';
import {newestAnswers,recallReview,rememberReview} from './lib/reviewed-send.mjs';
import {syncAuto} from './lib/one-tap-boards.mjs';
import {showAccepted} from './use-tap-results';
import {QuestionFields,answered} from './question-fields';
import {saveEmployerAnswers} from './lib/employer-answers.mjs';
import './one-tap.css';

export function Questions({record,done}) {
  const [current]=useState(()=>JSON.stringify([readSetup(),readResume()]));
  const [values,setValues]=useState<Record<number,any>>({});
  const [error,setError]=useState(''); const [busy,setBusy]=useState(false); const [keep,setKeep]=useState(false); const [remember,setRemember]=useState(false);
  const waiting=record.reviewedDocuments||record.held;
  const general=waiting ? record.questions.filter(item=>rememberable({question:item.question,answer:''})) : [];
  async function send(event) {
    event.preventDefault();
    if(busy || !event.nativeEvent.isTrusted || !navigator.userActivation?.isActive || window.top!==window.self ||
       document.visibilityState!=='visible') return;
    const entries=record.questions.map((item,i)=>({question:item.question,answer:values[i]}));
    if(entries.some(item=>!answered(item.answer))) {setError('Answer every question.');return;}
    setBusy(true);setError('');
    try {
      if(!waiting && current!==JSON.stringify([readSetup(),readResume()])) throw new Error('Your profile, resume or connection changed. Reopen this application and check the selected profile.');
      if(remember && !saveAnswers(entries.filter(rememberable))) throw new Error('Could not save on this device.');
      if(remember) void syncAuto().catch(()=>{});
      if(record.held) {
        showAccepted((await answerForm(record,entries)).job);
        // Keep the answers with this tab's copy, in case the form must be finished by hand.
        try {const copy=recallReview(record);rememberReview(record.key,{...copy,jobAnswers:newestAnswers(entries,copy.jobAnswers??[])});} catch { /* No copy in this tab. */ }
        done();
        return;
      }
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
    {!waiting&&<p>Check before sending · {readSetup().person.email} · {readResume()?.name}</p>}
    {record.questions.some(item=>/\b(?:salary|pay|compensation)\b/i.test(item.question)) && readSetup().facts.salary &&
      <p>Your saved expectation is <b>{readSetup().facts.salary}</b>. Check the employer’s range before answering. This answer will not change your saved amount.</p>}
    <QuestionFields questions={record.questions} values={values} setValues={setValues}/>
    <p>{waiting?(record.reviewedDocuments?'We’ll use the files you already reviewed.':'We’ll use your approved resume.')+(record.held?' Nothing is submitted until you approve the completed form.':''):'Personal declarations and exceptions apply only to this job. Other answers are saved on this device for reuse.'}</p>
    {!!general.length&&<><label className="check"><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/>{general.length===record.questions.length?'Remember these answers for other jobs':'Remember '+general.length+' of these answers for other jobs'}</label>
      {general.length<record.questions.length&&<small>{general.map(item=>item.question).join(' · ')}. The others depend on this job, or are personal, pay or legal questions.</small>}</>}
    {!waiting&&!record.laptop&&<label className="check"><input type="checkbox" checked={keep} onChange={e=>setKeep(e.target.checked)}/>Use all of these answers for other jobs at {record.company} too</label>}
    {error&&<p role="alert">{error}</p>}
    {/* The form event counts as trusted even after a script click, so check the click itself. */}
    <button className="primary" disabled={busy} onClick={event=>{if(!event.nativeEvent.isTrusted) event.preventDefault();}}><Zap size={15}/> {waiting?record.held?'Save answers and continue':'Approve answers and send':'Save and apply'}</button>
  </form>;
}
