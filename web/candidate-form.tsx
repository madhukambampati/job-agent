import React, {useId} from 'react';
import {Copy} from 'lucide-react';
import {fields} from '../extension/lib.mjs';
import {candidatePrompts} from './lib/candidate-form.mjs';
import './candidate-form.css';

export type PublicQuestion={label:string,required:boolean,field:string,type:string};
type Props={
  profile:Record<string,string>, answers:{question:string,value:string}[], questions:PublicQuestion[],
  manual?:{question:string,value:string}[], letter?:string,
  onProfile:(key:string,value:string)=>void, onAnswer:(i:number,value:string)=>void,
  locked:boolean, portal:string, copy:(value:string)=>void
};
const nameParts=['givenName','familyName'];
type Prompt={label:string,required:boolean,key?:string,index?:number,document?:string};

export default function CandidateForm({profile,answers,questions,manual:saved=[],letter='',onProfile,onAnswer,locked,portal,copy}:Props) {
  const heading=useId();
  const prompts:Prompt[]=portal==='Greenhouse' ? candidatePrompts(questions,answers) : [];
  // Greenhouse always asks for the two parts. Never guess where a name splits.
  const separateNames=portal==='Greenhouse';
  const missingName=separateNames && nameParts.some(key=>!profile[key]?.trim());
  const contactKeys=['name','email','tel',...Object.keys(fields).filter(key=>
    !['name','email','tel'].includes(key) && (Object.hasOwn(profile,key) || prompts.some(q=>q.key===key) || separateNames && nameParts.includes(key)))];
  const custom=prompts.filter(q=>q.index!==undefined);
  const unanswered=custom.filter(q=>q.required && !answers[q.index!].value.trim()).length;
  const manual=prompts.filter(q=>!q.key && q.index===undefined && !q.document);
  const files=prompts.filter(q=>q.document);

  function entry(label:string,value:string,change:(v:string)=>void,required=false,kind='text') {
    const props={value,readOnly:locked,autoComplete:'off',spellCheck:false,'aria-label':label,
      'aria-required':required,autoCapitalize:'off'};
    return <div className="candidate-entry">
      <label>{label}{required && <small>{value.trim()?'Required':'Required · Check this field'}</small>}
        {kind==='answer'
          ? <textarea {...props} rows={2} maxLength={2000} onChange={e=>change(e.target.value)}/>
          : <input {...props} type={kind} maxLength={240} onChange={e=>change(e.target.value)}/>}
      </label>
      <button type="button" disabled={!value.trim()} title={'Copy '+label} aria-label={'Copy '+label}
        onClick={()=>copy(value)}><Copy size={16} aria-hidden="true"/></button>
    </div>;
  }

  return <section aria-labelledby={heading} className="candidate-form">
    <h3 id={heading}>Application details</h3>
    <p>Check the details filled in on this device. Edits apply to this draft only. Use Copy to enter them on {portal || 'the employer’s form'}.</p>
    {missingName && <p>Greenhouse asks for your first and last name separately. Enter both below so the extension can fill them. Save them in your profile to reuse them.</p>}
    <div className="candidate-contacts">
      {contactKeys.map(key=>{
        const prompt=prompts.find(q=>q.key===key);
        return <React.Fragment key={key}>
          {entry(prompt?.label ?? fields[key],profile[key] ?? '',value=>onProfile(key,value),prompt?.required,
            key==='tel'||key==='email'?key:'text')}
        </React.Fragment>;
      })}
    </div>
    {!!custom.length && <>
      <h4>Screening questions</h4>
      <p role="status">{unanswered
        ? unanswered+' required '+(unanswered===1?'answer is':'answers are')+' missing. Enter what you know or finish on the employer’s form.'
        : 'Check each answer before sharing. Leave anything uncertain for the employer’s form.'}</p>
    </>}
    {custom.map(q=><React.Fragment key={q.index}>
      {entry(q.label,answers[q.index!].value,value=>onAnswer(q.index!,value),q.required,'answer')}
    </React.Fragment>)}
    {!prompts.length && answers.length>0 && <details>
      <summary>Reusable answers ({answers.length})</summary>
      <p>Compare each question with the employer’s wording before copying an answer.</p>
      {answers.map(({question,value},i)=><React.Fragment key={i}>
        {entry(question,value,next=>onAnswer(i,next),false,'answer')}
      </React.Fragment>)}
    </details>}
    {!!saved.length && <div className="candidate-manual">
      <strong>Answer these yourself</strong>
      <p>Saved in your profile. They are never filled in or shared for you. Check that each one is right for this job.</p>
      {saved.map(({question,value})=><div className="candidate-entry" key={question}>
        <p><b>{question}</b><br/>{value}</p>
        <button type="button" title={'Copy '+question} aria-label={'Copy '+question} onClick={()=>copy(value)}><Copy size={16} aria-hidden="true"/></button>
      </div>)}
    </div>}
    {!!letter.trim() && <p><button type="button" onClick={()=>copy(letter)}><Copy size={16} aria-hidden="true"/> Copy cover letter text</button> For forms that ask for the letter in a text box.</p>}
    {!!files.length && <p><strong>Requested documents</strong> · {files.map(q=>q.label+(q.required?' (required)':'')).join(', ')}. Review and download the drafts before attaching or pasting them yourself.</p>}
    {!!manual.length && <div className="candidate-manual">
      <strong>Complete on {portal}</strong>
      <ul>{manual.map((q,i)=><li key={i}>{q.label}{q.required?' (required)':''}</li>)}</ul>
    </div>}
    {!!prompts.length && <p>Check {portal} for additional questions and any required consent.</p>}
  </section>;
}
