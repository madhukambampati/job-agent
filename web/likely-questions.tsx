import React,{useMemo,useState} from 'react';
import {activeProfile,readProfiles} from './lib/profiles.mjs';
import {Copy} from 'lucide-react';
import {draftAnswers} from './lib/answer-drafts.mjs';

// Work questions only. Every answer stays on this page and is editable.
export default function LikelyQuestions({resume,title,description,copy}:{resume:string,title:string,description:string,copy:(value:string)=>void}) {
  const [open,setOpen]=useState(false);
  const [useProfile,setUseProfile]=useState(false);
  const employment=useMemo(()=>{
    if (!open) return '';
    try {return activeProfile(readProfiles())?.details.employment || '';} catch {return '';}
  },[open]);
  const rows=useMemo(()=>open?draftAnswers({resume,title,description,employment:useProfile ? employment : ''}):[],
    [open,resume,title,description,employment,useProfile]);
  return <details className="likely-questions" onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary>Draft answers to likely screening questions</summary>
    <p>Check each example against the employer’s question before copying. Reasons for applying, years, pay, work permit and personal questions are left to you.</p>
    {employment && <label className="check"><input type="checkbox" checked={useProfile} onChange={e=>setUseProfile(e.target.checked)}/> Also use my saved Profile employment history</label>}
    {open && !rows.length && <p>No supported work examples found.</p>}
    {rows.map(row=><Answer key={row.question+row.answer} row={row} copy={copy}/>)}
  </details>;
}

function Answer({row,copy}:{row:ReturnType<typeof draftAnswers>[number],copy:(value:string)=>void}) {
  const [text,setText]=useState(row.answer);
  return <div className="likely-answer">
    <label>{row.question}<textarea rows={4} maxLength={2000} value={text} onChange={event=>setText(event.target.value)}/></label>
    <div className="actions"><button type="button" disabled={!text.trim()} onClick={()=>copy(text)}><Copy size={15} aria-hidden="true"/> Copy answer</button>
      {text!==row.answer && <small>Edited · check any new claims.</small>}</div>
    {row.sources.map(source=><p key={source.text} className="muted"><strong>{source.origin} · line {source.line}</strong> “{source.text}”</p>)}
  </div>;
}
