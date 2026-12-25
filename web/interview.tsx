import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCheck, ClipboardCheck, Copy, LockKeyhole, Mail, MessagesSquare, Pause, Play } from 'lucide-react';
import { readLocal } from './lib/local.mjs';
import { checklist, followUp, interviewRole, messageKinds, practiceJobs, practiceLevels, practiceRoles, questions, star } from './lib/interview.mjs';
import './interview.css';

type Job = {title:string,company:string,description:string};
type Round = ReturnType<typeof questions>;
const empty: Job = {title:'',company:'',description:''};

function CopyButton({text,label}:{text:string,label:string}) {
  const [status,setStatus] = useState('');
  useEffect(()=>setStatus(''),[text]);
  return <>
    <button disabled={!text.trim()} onClick={async()=>{
      try {await navigator.clipboard.writeText(text);setStatus('Copied.');}
      catch {setStatus('Select the text and copy it manually.');}
    }}><Copy size={16}/> {label}</button>
    <span className="muted" role="status">{status}</span>
  </>;
}

function FollowUp({job}:{job:Job}) {
  const [kind,setKind]=useState(messageKinds[0]);
  const [recipient,setRecipient]=useState('');
  const [sender,setSender]=useState('');
  const [detail,setDetail]=useState('');
  const [edited,setEdited]=useState<string|null>(null);
  const original=followUp(kind,job,recipient,sender,detail);
  return <section className="panel">
    <h2>Follow-up messages</h2>
    <p className="muted">Choose the template that fits what happened. Check every detail before copying it into your email.</p>
    <fieldset disabled={edited!==null}>
      <label>Message type<select value={kind} onChange={e=>setKind(e.target.value)}>
        {messageKinds.map(option=><option key={option}>{option}</option>)}
      </select></label>
      <div className="fields">
        <label>Recipient’s name<input maxLength={80} autoComplete="off" value={recipient} onChange={e=>setRecipient(e.target.value)}/></label>
        <label>Your name<input maxLength={80} autoComplete="off" value={sender} onChange={e=>setSender(e.target.value)}/></label>
      </div>
      <label>Personal detail <small>Optional</small>
        <textarea rows={2} value={detail} onChange={e=>setDetail(e.target.value)} maxLength={500}
          placeholder={kind===messageKinds[3]?'Your proposed amount, currency and pay period':'Add a sentence about the role or conversation.'}/>
      </label>
    </fieldset>
    <label>Editable message<textarea rows={12} value={edited??original} maxLength={8000} onChange={e=>setEdited(e.target.value)}/></label>
    {edited!==null && <p className="muted">Reset the message to change the template or use updated job details.</p>}
    <div className="actions">
      <CopyButton label="Copy message" text={edited??original}/>
      {edited!==null && <button onClick={()=>setEdited(null)}>Reset message</button>}
    </div>
    <p className="muted">The first line is the subject. Replace bracketed details. AspirantsForYou does not send email.</p>
  </section>;
}

function Checklist() {
  const [done,setDone]=useState<boolean[]>(()=>checklist.map(()=>false));
  const n=done.filter(Boolean).length;
  return <section className="panel prep-list">
    <h2><ClipboardCheck size={19}/> Preparation checklist</h2>
    <div className="prep-row"><progress max={done.length} value={n} aria-label="Checklist progress"/><span>{n} of {done.length}</span></div>
    {checklist.map((item,i)=><label className="check" key={item}>
      <input type="checkbox" checked={done[i]} onChange={()=>setDone(done.map((value,index)=>index===i?!value:value))}/>
      <span>{item}</span>
    </label>)}
  </section>;
}

function Clock({active}:{active:boolean}) {
  const [seconds,setSeconds]=useState(0);
  useEffect(()=>{
    if (!active) return;
    const start=performance.now();
    let passed=0;
    const timer=setInterval(()=>{
      const elapsed=Math.floor((performance.now()-start)/1000);
      const delta=elapsed-passed;
      setSeconds(value=>value+delta);
      passed=elapsed;
    },1000);
    return ()=>clearInterval(timer);
  },[active]);
  return <span role="timer" aria-label="Elapsed interview time">{Math.floor(seconds/60)}m {seconds%60}s</span>;
}

function Practice({round,mock,start,finish}:{round:Round,mock:boolean,start:()=>void,finish:()=>void}) {
  const [index,setIndex]=useState(0);
  const [answers,setAnswers]=useState<Record<number,string[]>>({});
  const [paused,setPaused]=useState(false);
  const [review,setReview]=useState(false);
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{ if(mock) heading.current?.focus(); },[mock]);
  const question=round[index], parts=answers[index]??[];
  const answer=(i:number)=>(answers[i]??[]).map(part=>part?.trim()).filter(Boolean).join('\n\n');
  function write(i:number,value:string) {
    const next=[...parts]; next[i]=value; setAnswers({...answers,[index]:next});
  }
  function move(i:number,summary=false) {
    setIndex(i);setReview(summary);
    requestAnimationFrame(()=>heading.current?.focus());
  }
  const summary=round.map(({text},i)=>text+'\n'+(answer(i)||'No written answer.')).join('\n\n');
  return <section className="panel practice-panel">
    <div className="prep-row">
      <h2 ref={heading} tabIndex={-1}>{review?'Review your answers':mock?'Mock interview':'Practice questions'}</h2>
      {mock ? <div className="prep-buttons"><Clock active={!paused&&!review}/>
        {!review&&<button onClick={()=>setPaused(!paused)}>{paused?<><Play size={15}/> Resume</>:<><Pause size={15}/> Pause</>}</button>}
      </div> : <button className="primary" onClick={start}><Play size={16}/> Start mock interview</button>}
    </div>
    {paused ? <p role="status">Interview paused. Resume when you’re ready.</p> : review ? <>
      <p className="muted">Read each answer aloud. Check that you explained what you did, why you chose it and what changed.</p>
      {round.map((q,i)=><div key={q.type} className="prep-recap">
        <h3>{q.text}</h3><p>{answer(i)||'No written answer.'}</p><button onClick={()=>move(i)}>Revisit question {i+1}</button>
      </div>)}
      <div className="actions"><CopyButton label="Copy practice notes" text={summary}/></div>
    </> : <>
      {!mock&&<div className="prep-buttons prep-questions" role="group" aria-label="Choose a question">
        {round.map((q,i)=><button key={q.type} aria-pressed={index===i} onClick={()=>setIndex(i)}>{q.type}</button>)}
      </div>}
      <div className="prep-question" aria-live="polite" aria-atomic="true">
        <span>Question {index+1} of {round.length} · {question.type}</span>
        <h3>{question.text}</h3>
      </div>
      {!mock && <p className="muted">{question.hint}</p>}
      {!mock && question.example && <details key={index}><summary>See an example opening</summary>
        <blockquote>{question.example}</blockquote></details>}
      {question.star ? <fieldset>
        <legend>Build a STAR answer</legend>
        {star.map(([label,hint],i)=><label key={label}>{label}
          <textarea rows={2} maxLength={1500} placeholder={hint} value={parts[i]??''} onChange={e=>write(i,e.target.value)}/>
        </label>)}
        {answer(index)&&<div className="prep-recap"><h3>Your STAR answer</h3><p>{answer(index)}</p></div>}
      </fieldset> : <label>Your answer<textarea rows={5} maxLength={6000} placeholder="Practise aloud or write your answer here."
        value={parts[0]??''} onChange={e=>write(0,e.target.value)}/></label>}
      <div className="actions">
        {index>0&&<button onClick={()=>move(index-1)}><ArrowLeft size={15}/> Previous</button>}
        {index<round.length-1
          ? <button className="primary" onClick={()=>move(index+1)}>Next question <ArrowRight size={16}/></button>
          : <button className="primary" onClick={()=>move(index,true)}><CheckCheck size={16}/> Review answers</button>}
        {!mock&&answer(index)&&<CopyButton label="Copy answer" text={answer(index)}/>}
      </div>
    </>}
    {mock ? <button onClick={()=>{
      if (!Object.keys(answers).length || confirm('End this mock interview and clear its written notes?')) finish();
    }}>End mock interview</button> : review
      ? <button onClick={()=>move(0)}>Back to practice</button>
      : <p className="muted">The mock interview runs through five questions with a timer and a review at the end. Your practice notes stay separate.</p>}
  </section>;
}

function Session() {
  const [choices]=useState(()=>practiceJobs(readLocal('saved',[]).reverse(),readLocal('recent',[]),readLocal('tracker',[]).reverse()));
  const [selected,setSelected]=useState('');
  const [job,setJob]=useState<Job>(empty);
  const [role,setRole]=useState('general');
  const [level,setLevel]=useState('experienced');
  const [mock,setMock]=useState(false);
  const [messages,setMessages]=useState(false);
  const round=useMemo(()=>questions(role,level,job),[role,level,job]);
  function choose(value:string) {
    const next=value===''?empty:choices[Number(value)];
    if(!next) return;
    setSelected(value);setJob(next);setRole(interviewRole(next.title));
  }
  function edit(key:keyof Job,value:string) {
    setJob({...job,[key]:value});
    if(key==='title')setRole(interviewRole(value));
  }
  return <div className="wrap interview" spellCheck={false}>
    <header className="prep-row">
      <div><h1>Interview Preparation</h1><p>Rehearse for a role, organize your examples and plan your follow-up.</p></div>
      <span><LockKeyhole size={15}/> This tab only</span>
    </header>
    {!mock&&<section className="panel setup-interview" aria-label="Practice settings">
      <div className="prep-pickers">
        <label>Choose a job<select value={selected} onChange={e=>choose(e.target.value)}>
          <option value="">General practice or enter a job</option>
          {choices.map(({group,title,company},i)=><option value={i} key={i}>{group} · {title} · {company}</option>)}
        </select></label>
        <label>Role<select value={role} onChange={e=>setRole(e.target.value)}>
          {practiceRoles.map(([id,name])=><option key={id} value={id}>{name}</option>)}
        </select></label>
        <label>Experience level<select value={level} onChange={e=>setLevel(e.target.value)}>
          {practiceLevels.map(([id,name])=><option key={id} value={id}>{name}</option>)}
        </select></label>
      </div>
      <details><summary>{selected?'Review job details':'Enter job details'}</summary>
        <div className="fields">
          <label>Job title<input autoComplete="off" maxLength={240} value={job.title} onChange={e=>edit('title',e.target.value)}/></label>
          <label>Company<input autoComplete="off" maxLength={240} value={job.company} onChange={e=>edit('company',e.target.value)}/></label>
        </div>
        <label>Job description <small>Optional</small><textarea rows={4} value={job.description} maxLength={12000}
          placeholder="Paste a description to practise a skill the employer mentions." onChange={e=>edit('description',e.target.value)}/></label>
      </details>
    </section>}
    <div className="prep-grid">
      <div>
        {!mock&&<div className="prep-buttons prep-options" role="group" aria-label="Interview tools">
          <button aria-pressed={!messages} onClick={()=>setMessages(false)}><MessagesSquare size={17}/> Practice</button>
          <button aria-pressed={messages} onClick={()=>setMessages(true)}><Mail size={17}/> Follow-up messages</button>
        </div>}
        <div hidden={messages||mock}>
          <Practice key={selected+'-'+role+'-'+level} round={round} mock={false} start={()=>setMock(true)} finish={()=>{}}/>
        </div>
        {mock&&<Practice round={round} mock start={()=>{}} finish={()=>setMock(false)}/>}
        <div hidden={!messages||mock}><FollowUp key={selected} job={job}/></div>
      </div>
      <aside>
        <Checklist key={selected}/>
        <p className="muted">Notes and drafts stay in memory. Copy anything you need before changing the job, role or experience level, or leaving this page.</p>
      </aside>
    </div>
  </div>;
}

export default function Interview() {
  const [reset,setReset]=useState(0);
  useEffect(()=>{
    const clear=(event:PageTransitionEvent)=>{if(event.persisted)setReset(n=>n+1);};
    window.addEventListener('pageshow',clear);
    return ()=>window.removeEventListener('pageshow',clear);
  },[]);
  return <Session key={reset}/>;
}
