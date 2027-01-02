import React,{useMemo,useState} from 'react';
import {activeProfile,readProfiles} from './lib/profiles.mjs';
import {Copy} from 'lucide-react';
import {draftAnswers,draftForQuestion} from './lib/answer-drafts.mjs';

// Work questions only. Every answer stays on this page and is editable.
export default function LikelyQuestions({resume,title,description,copy}:{resume:string,title:string,description:string,copy:(value:string)=>void}) {
  const [question,setQuestion]=useState('');
  const [open,setOpen]=useState(false);
  const [useProfile,setUseProfile]=useState(false);
  const employment=useMemo(()=>{
    if (!open) return '';
    try {return activeProfile(readProfiles())?.details.employment || '';} catch {return '';}
  },[open]);
  const rows=useMemo(()=>open?draftAnswers({resume,title,description,employment:useProfile ? employment : ''}):[],
    [open,resume,title,description,employment,useProfile]);
  const exact=useMemo(()=>open && question.trim() ?
    draftForQuestion(question,resume,useProfile ? employment : '') : null,[open,question,resume,employment,useProfile]);
  return <details className="likely-questions" onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary>Screening questions · Paste a question or review drafts</summary>
    <p>Check each example against the employer’s question before copying. Reasons for applying, years, pay, work permit and personal questions are left to you.</p>
    {employment && <label className="check"><input type="checkbox" checked={useProfile} onChange={e=>setUseProfile(e.target.checked)}/> Also use my saved Profile employment history</label>}
    <label>Paste an employer’s work question
      <textarea rows={2} maxLength={1000} value={question} onChange={event=>setQuestion(event.target.value)}
        placeholder="Describe your experience with Playwright."/>
    </label>
    {question.trim() && (exact ? <Answer key={JSON.stringify(exact)} row={exact} label="Your draft · review before copying" copy={copy}/> :
      <p role="status">Answer this one yourself. Only supported work examples can be drafted here.</p>)}
    {question.trim() && <button type="button" onClick={()=>setQuestion('')}>Clear question and show examples</button>}
    <div hidden={!!question.trim()}>
      {open && !rows.length && <p>No supported work examples found.</p>}
      {rows.map(row=><Answer key={JSON.stringify(row)} row={row} copy={copy}/>)}
    </div>
  </details>;
}

function Answer({row,copy,label}:{label?:string,row:ReturnType<typeof draftAnswers>[number],copy:(value:string)=>void}) {
  const [text,setText]=useState(row.answer);
  return <div className="likely-answer">
    <label>{label ?? row.question}<textarea rows={4} maxLength={2000} value={text} onChange={event=>setText(event.target.value)}/></label>
    <div className="actions"><button type="button" disabled={!text.trim()} onClick={()=>copy(text)}><Copy size={15} aria-hidden="true"/> Copy answer</button>
      {text!==row.answer && <small>Edited · check any new claims.</small>}</div>
    {row.sources.map(source=><p key={source.text} className="muted"><strong>{source.origin} · line {source.line}</strong> “{source.text}”</p>)}
  </div>;
}
