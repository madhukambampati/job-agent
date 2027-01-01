import React,{useMemo,useState} from 'react';
import {Copy} from 'lucide-react';
import {draftAnswers} from './lib/answer-drafts.mjs';

// Work questions only. Every answer stays on this page and is editable.
export default function LikelyQuestions({resume,title,description,copy}:{resume:string,title:string,description:string,copy:(value:string)=>void}) {
  const [open,setOpen]=useState(false);
  const rows=useMemo(()=>open?draftAnswers({resume,title,description}):[],[open,resume,title,description]);
  return <details className="likely-questions" onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary>Draft answers to likely screening questions</summary>
    <p>Written only from lines in your resume. Check them against the employer’s exact question, then edit and copy. Reasons for applying, years, pay, work permit and personal questions are left to you.</p>
    {open && !rows.length && <p>Your resume has no work examples to draft from.</p>}
    {rows.map(row=><Answer key={row.question+row.answer} row={row} copy={copy}/>)}
  </details>;
}

function Answer({row,copy}:{row:ReturnType<typeof draftAnswers>[number],copy:(value:string)=>void}) {
  const [text,setText]=useState(row.answer);
  return <div className="likely-answer">
    <label>{row.question}<textarea rows={4} maxLength={2000} value={text} onChange={event=>setText(event.target.value)}/></label>
    <div className="actions"><button type="button" disabled={!text.trim()} onClick={()=>copy(text)}><Copy size={15} aria-hidden="true"/> Copy answer</button>
      <small>From resume {row.sources.length===1?'line':'lines'} {row.sources.map(source=>source.line).join(', ')}</small></div>
  </div>;
}
