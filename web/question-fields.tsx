import React,{useMemo} from 'react';
import {FileText} from 'lucide-react';
import {readLocal} from './lib/local.mjs';
import {preferredResume} from './lib/resume-choice.mjs';
import {answerHint} from './lib/answer-hints.mjs';

export const answered=value=>Array.isArray(value)?value.length>0:Boolean(value?.trim());

// Lines from the applicant's resume, shown on request. A draft only fills the
// box. The applicant still edits it and approves the application.
function Hint({hint,use}) {
  if(!hint) return null;
  return <details className="qf-hint"><summary><FileText size={14}/> From your resume</summary>
    {!!hint.lines.length&&<ul>{hint.lines.map(line=><li key={line}>{line}</li>)}</ul>}
    {!!hint.missing.length&&<p>Your resume does not mention {hint.missing.join(', ')}.</p>}
    {hint.counted&&<p>Count the years yourself. These lines are only a reminder.</p>}
    {use&&hint.draft&&<><button type="button" onClick={()=>use(hint.draft)}>Use as a draft</button><small>Edit it into your own answer before you send.</small></>}
  </details>;
}

export function QuestionFields({questions,values,setValues}) {
  const set=(i,value)=>setValues({...values,[i]:value});
  const hints=useMemo(()=>{
    const resume=preferredResume(readLocal('resumes',[]))?.text ?? '';
    return questions.map(item=>answerHint(item.question,resume));
  },[questions]);
  return questions.map((item,i)=><React.Fragment key={i}>{item.type==='many' ? <fieldset><legend>{item.question}</legend>{item.options.map(option=>
      <label className="check" key={option}><input type="checkbox" checked={(values[i]??[]).includes(option)} onChange={e=>{const now=values[i]??[];set(i,e.target.checked?[...now,option]:now.filter(x=>x!==option));}}/>{option}</label>)}</fieldset>
    : <label>{item.question}{item.options ? <select value={values[i]??''} onChange={e=>set(i,e.target.value)}><option value="">Choose</option>{item.options.map(option=><option key={option}>{option}</option>)}</select>
      : item.type==='long' ? <textarea rows={4} maxLength={5000} value={values[i]??''} onChange={e=>set(i,e.target.value)}/>
      : <input maxLength={2000} value={values[i]??''} onChange={e=>set(i,e.target.value)}/>}</label>}
    <Hint hint={hints[i]} use={item.options||answered(values[i])?undefined:text=>set(i,item.type==='long'?text:text.replace(/\n/g,' '))}/></React.Fragment>);
}
