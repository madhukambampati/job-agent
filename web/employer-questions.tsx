import React,{useState} from 'react';
import {CheckCircle2,ClipboardList} from 'lucide-react';
import {employerAnswers,forgetEmployer,formIds,loadForms,openQuestions,saveEmployerAnswers} from './lib/employer-answers.mjs';
import {companyId,syncAuto} from './lib/one-tap-boards.mjs';
import {QuestionFields,answered} from './question-fields';

function Employer({row,changed}) {
  const [values,setValues]=useState<Record<number,any>>({}); const [message,setMessage]=useState('');
  const {company,questions}=row, files=questions.some(item=>item.type==='file'), list=questions.filter(item=>item.type!=='file');
  function save(event) {
    event.preventDefault();
    // Skipped questions are asked again when the owner applies.
    const entries=list.flatMap((item,i)=>answered(values[i])?[{question:item.question,answer:values[i]}]:[]);
    if(!entries.length){setMessage('Answer at least one question.');return;}
    if(!saveEmployerAnswers(company,entries)){setMessage('Could not save on this device.');return;}
    setValues({});changed(company);
  }
  return <details><summary>{company.name} <b>{questions.length?questions.length+(questions.length===1?' question':' questions'):<><CheckCircle2 size={15}/> Ready</>}</b></summary>
    {files&&<p>This employer also asks for another file. Open its form to apply.</p>}
    {!!list.length&&<form className="ot-questions" onSubmit={save}><QuestionFields questions={list} values={values} setValues={setValues}/>
      <p>Used only for jobs at {company.name}, and only when the question and choices are the same.</p>{message&&<p role="alert">{message}</p>}
      <button className="primary">Save for {company.name}</button></form>}
    {!!employerAnswers(company).length&&<button onClick={()=>{forgetEmployer(company);changed(company);}}>Delete my answers for {company.name}</button>}
  </details>;
}

export function EmployerQuestions({from}) {
  const [forms,setForms]=useState<Record<string,any>>({}); const [busy,setBusy]=useState(false); const [message,setMessage]=useState('');
  const [,draw]=useState(0);
  const wanted=from.list.map(company=>({company,ids:formIds(from.boards[companyId(company)]?.jobs)})).filter(({ids})=>ids.length);
  async function check() {
    setBusy(true);setMessage('');
    const queue=[...wanted], next:Record<string,any>={}; let failed=0;
    // Two employers at a time, on request only.
    await Promise.all([0,1].map(async()=>{for(let row=queue.shift();row;row=queue.shift()) try{next[companyId(row.company)]=await loadForms(row.company,row.ids);}catch{failed++;}}));
    setForms(next);setBusy(false);
    setMessage([!Object.keys(next).length&&!failed?'No followed Greenhouse employer has a matching job today.':'',failed?failed+' did not respond. Try again later.':''].filter(Boolean).join(' '));
  }
  const rows=wanted.flatMap(({company})=>forms[companyId(company)]?[{company,questions:openQuestions(company,forms[companyId(company)])}]:[]).sort((a,b)=>b.questions.length-a.questions.length);
  const open=rows.filter(row=>row.questions.length).length;
  return <section className="ck-panel ot-employers" id="employer-questions"><h2><ClipboardList size={18}/>Employer questions</h2>
    <p>Most employers ask extra questions. Answer them once here and Apply will not stop for them.</p>
    <button className={rows.length?'':'primary'} disabled={busy||!!from.waiting} onClick={()=>void check()}>{busy?'Checking…':from.waiting?'Loading jobs…':rows.length?'Check again':'Find questions'}</button>
    {!!rows.length&&<p role="status">{open?open+(open===1?' employer needs':' employers need')+' answers.':'All ready.'}</p>}
    {rows.map(row=><Employer key={companyId(row.company)} row={row} changed={()=>{draw(n=>n+1);void syncAuto().catch(reason=>setMessage('Saved here. Auto-apply was not updated. '+reason.message));}}/>)}
    {message&&<p role="status">{message}</p>}
    <p>Greenhouse employers only. Ashby shows its questions after you tap Apply.</p>
  </section>;
}
