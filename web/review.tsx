import React, { useDeferredValue, useMemo, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, Check, FileText, Mail, Minus, Plus, Sparkles } from 'lucide-react';
import { learningLinks } from './lib/learning.mjs';
import { documentLayout } from './lib/document-layout.mjs';
import { criterionLabel, matchNote, matchStatus, type scoreResume } from './lib/scoring.mjs';
import type { prepareApplication } from './lib/application.mjs';
import { checkClaims } from './lib/fact-ledger.mjs';
import './review.css';

type Report = ReturnType<typeof scoreResume> & {thin?:boolean};
type Draft = ReturnType<typeof prepareApplication>;

export function MatchSummary({report,excerpt}:{report:Report|null,excerpt:boolean}) {
  if (!report) return <p className="notice" role="status">Resume edited. Recalculate the match to update the score and evidence.</p>;
  const shared = report.breakdown.filter(item => item.evidence);
  const missing = report.breakdown.filter(item => !item.evidence);
  const absent = missing.filter(item => matchStatus(item) === 'missing'), unsure = missing.filter(item => matchStatus(item) === 'unverified');
  const learn=learningLinks(missing);
  const required = missing.filter(item => item.mandatory);
  return <section className="match-panel" aria-label="Match report">
    <div className="proof-header"><b>Estimated resume-to-job match score.</b>
      <strong role="status" className={report.score===null ? undefined : 'estimate-ring'}>
        {report.score!==null && <svg aria-hidden="true" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="4">
          <circle cx="24" cy="24" r="21" opacity=".15"/>
          <circle cx="24" cy="24" r="21" pathLength="100" strokeDasharray={report.score+' 100'} transform="rotate(-90 24 24)"/>
        </svg>}
        {report.score === null ? 'Unscored' : report.score + '%'}
      </strong></div>
    {excerpt && <p>Based on a posting excerpt. Use the full description to check all requirements.</p>}
    {report.score === null && !report.thin && <p>No scorable criteria detected. Check the full posting manually.</p>}
    {!!required.length && <p><b>Required but unverified</b> · {required.map(item=>criterionLabel(item)).join(', ')}</p>}
    {report.total>0 && <p className="match-points">{report.earned} of {report.total} weighted points · {shared.length} of {report.breakdown.length} criteria supported</p>}
    {report.score!==null && report.score<50 && report.breakdown.length>2 && <p className="notice" role="status"><strong>Weak match</strong> · Your resume shows {shared.length} of the {report.breakdown.length} things this job asks for. The drafts can only use what your resume says, so they will read less relevant here. <a href="/jobs/matches/">See closer matches</a></p>}
    {report.reasons.map(reason=><p key={reason}>{reason}</p>)}
    <div className="match-terms">
      <p><b>Shared terms</b>{shared.length ? shared.map(item=>
        <span key={item.skill}><Check size={15} aria-hidden="true"/>{criterionLabel(item)}</span>) : 'None detected'}</p>
      <p><b>Not found in your resume</b>{absent.length ? absent.map(item=>
        <span key={item.skill}>{criterionLabel(item)}</span>) : 'None detected'}</p>
      {!!unsure.length && <p><b>Check yourself</b>{unsure.map(item=>
        <span key={item.skill}>{criterionLabel(item)}</span>)}</p>}
    </div>
    {!!missing.length && <details className="match-notes"><summary>Why are these not counted?</summary>
      <ul>{[...unsure,...absent].map(item=><li key={item.skill}><b>{criterionLabel(item)}</b> · {matchNote(item)}</li>)}</ul></details>}
    <details>
      <summary>Why this match?</summary>
      <p>Required criteria carry 4 points, other criteria 3 and preferred criteria 1. Each counts once. Only include qualifications you can support. This estimate cannot predict an employer’s ATS decision.</p>
      {report.breakdown.map(item=>{
        const {skill,source,evidence,related,weight,mention}=item;
        return <div className="match-evidence" key={skill}>
          <b>{criterionLabel(item)} · {evidence ? weight : 0}/{weight} · {weight===4?'Required':weight===1?'Preferred':'Relevant'}</b>
          <p><b>Job</b> · {source}</p><p><b>Resume</b> · {evidence || (mention ? 'Mentioned, verify the requirement · '+mention : matchStatus(item)==='missing' ? 'No supporting text found' : 'No supporting text found. Check it yourself')}</p>
          {!!related.length && <p>Related terms only · {related.join(', ')}</p>}
        </div>;})}
    </details>
    {learn.length>0 && <div className="learning">
      <b>Explore these topics on TechVisual</b>
      <p>Opens a separate site. Your resume and score stay here.</p>
      <div>{learn.map(({href,label})=><a key={href} href={href} target="_blank" referrerPolicy="no-referrer" rel="noopener noreferrer">{label} ↗</a>)}</div>
    </div>}
  </section>;
}

function ChangeList({draft,reveal}:{draft:Draft,reveal:(line:number)=>void}) {
  // Prioritize content edits. A long PDF can have hundreds of formatting
  // references, all available on demand without crowding out the actual edits.
  const formatting=(change:string)=>Number(/^(Rejoined|Separated) /.test(change));
  const changes=[...new Set(draft.changes)].sort((a,b)=>formatting(a)-formatting(b));
  function entry(change:string) {
    const links=draft.changeEvidence.filter(row=>row.change===change);
    const quote=({line,evidence,term}:Draft['changeEvidence'][number],i:number)=>
      <blockquote key={i}><button className="source-line" onClick={()=>reveal(line)}>{term ? term+' · ' : ''}Line {line}</button> · {evidence}</blockquote>;
    return <li key={change}>{change}
      {links.length>0 && quote(links[0],0)}
      {links.length>1 && <details><summary>More evidence ({links.length-1})</summary>{links.slice(1).map(quote)}</details>}
    </li>;
  }
  return <details className="change-list">
    <summary>What changed in these drafts?</summary>
    <ul>{changes.slice(0,5).map(entry)}</ul>
    {changes.length>5 && <details><summary>More changes ({changes.length-5})</summary>
      <ul>{changes.slice(5).map(entry)}</ul></details>}
  </details>;
}

// Match identical lines by count, so repeated text never hides a deletion.
// Keep comparisons linear and show reordered text in the full documents.
function difference(before:string,after:string) {
  const counts = new Map<string,number>();
  const lines = (text:string) => text.split(/\r\n?|\n/).map(line=>line.trim()).filter(Boolean);
  for (const line of lines(before)) counts.set(line,(counts.get(line) ?? 0) + 1);
  return lines(after).filter(line=>{
    const count = counts.get(line) ?? 0;
    if (!count) return true;
    counts.set(line,count - 1);
    return false;
  });
}

export type Template = 'classic'|'modern'|'compact';
// Studio and Apply share one explicit accuracy gate. Jumping to it never
// checks it, and a second style change keeps the explanation visible.
export function useAccuracyCheck(template:Template) {
  const input=useRef<HTMLInputElement>(null);
  const id=React.useId();
  const [state,setState]=useState<'pending'|'approved'|'layout'>('pending');
  const changed=state==='layout';
  function goToCheck() {
    input.current?.scrollIntoView({block:'center'});
    input.current?.focus({preventScroll:true});
  }
  return {
    approved:state==='approved',
    confirm:()=>setState('approved'),
    revoke:(reason?:'template')=>setState(was=>reason==='template' && was!=='pending'?'layout':'pending'),
    goToCheck,
    reconfirm:changed ? goToCheck : undefined,
    inputProps:{ref:input,'aria-describedby':changed?id:undefined},
    reminder:changed && <p id={id}><strong>Accuracy check reset.</strong> Review the {template[0].toUpperCase()+template.slice(1)} layout and confirm again.</p>,
  };
}

type ReviewProps = {
  original:string, name:string, draft:Draft, edited:boolean, template:Template,
  onTemplate:(value:Template)=>void, focus?:'resume'|'letter', reconfirm?:()=>void,
  onUseResume?:(text:string)=>void, generatedResume:string, onReviewDetails?:()=>void,
  allow?:string[],
};

// Flags wording that neither the resume nor the applicant's own job details state.
export function ClaimCheck({resume,text,allow}:{resume:string,text:string,allow:string[]}) {
  const shown=useDeferredValue(text), key=allow.join('\n');
  const {unsupported}=useMemo(()=>checkClaims({resume,text:shown,allow}),[resume,shown,key]);
  if(!unsupported.length) return <p className="claim-check" role="status"><Check size={16} aria-hidden="true"/> Every name, number, skill and credential here was found in your resume or job details.</p>;
  return <div className="claim-check notice" role="status"><strong>Not found in your resume</strong>
    <ul>{unsupported.slice(0,8).map(item=><li key={item.kind+item.value}><b>{item.value}</b> · {item.quote}</li>)}</ul>
    {unsupported.length>8 && <p>And {unsupported.length-8} more.</p>}
    <p>Keep only what is true. Remove anything you cannot support.</p></div>;
}

export function DocumentReview({original,name,draft,edited,template,onTemplate,focus,reconfirm,onUseResume,generatedResume,onReviewDetails,allow=[]}:ReviewProps) {
  const [zoom,setZoom]=useState(100);
  const paper=useRef<HTMLDivElement>(null);
  const [kind,setKind] = useState<'resume'|'letter'>('resume');
  const comparison=useRef<HTMLDetailsElement>(null);
  const [selectedLine,setSelectedLine]=useState(0);
  const lines=useMemo(()=>original.split(/\r\n?|\n/),[original]);
  function reveal(line:number) {
    if(!comparison.current) return;
    comparison.current.open=true;setSelectedLine(line);
    requestAnimationFrame(()=>{
      const focus=comparison.current?.querySelector<HTMLElement>('mark');
      focus?.focus({preventScroll:true});focus?.scrollIntoView({block:'center'});
    });
  }
  const resume = useDeferredValue(draft.resumeText);
  const letter = useDeferredValue(draft.letterText);
  const originalCounts=useMemo(()=>{
    const counts=new Map<string,number>();
    for(const {text} of documentLayout(original,'resume')){
      const key=text.trim();
      counts.set(key,(counts.get(key)??0)+1);
    }
    return counts;
  },[original]);
  const shown = focus ?? kind;
  const current = shown === 'resume' ? resume : letter;
  const rows = useMemo(()=>{
    if (current.split(/\r\n?|\n/,2001).length>2000) return null;
    // Match by occurrence, so highlighting an additional line never turns
    // all existing copies of that line green. This affects the preview only.
    const source=new Map(shown==='resume'?originalCounts:undefined);
    return documentLayout(current,shown).map(row=>{
      const key=row.text.trim();
      const count=source.get(key) ?? 0;
      if (count) source.set(key,count-1);
      return {...row,changed:shown==='resume' && !count};
    });
  },[current,shown,originalCounts]);
  const added = useMemo(()=>difference(original,resume),[original,resume]);
  const removed = useMemo(()=>difference(resume,original),[original,resume]);
  const isResume=shown==='resume';
  const otherVersion=draft.resumeText===original ? generatedResume : original;
  const isCustom=draft.resumeText!==original && draft.resumeText!==generatedResume;
  const reference=draft.changeEvidence.find(item=>!!item.term) ?? draft.changeEvidence[0];
  function chooseVersion() {
    if (!onUseResume || (isCustom && !confirm('Replace your edited resume with the original? Your current resume edits will be lost.'))) return;
    onUseResume(otherVersion);
  }
  function nextDocument() {
    setKind('letter');
    requestAnimationFrame(()=>{
      paper.current?.focus({preventScroll:true});
      paper.current?.scrollIntoView({block:'nearest'});
    });
  }
  return <section className="document-review" aria-label="Review documents">
    <div className="review-switch">
      <h3><FileText size={18} aria-hidden="true"/> Document preview</h3>
      {!focus && <div role="group" aria-label="Choose document preview">
        <button type="button" aria-pressed={isResume} onClick={()=>setKind('resume')}>Resume preview</button>
        <button type="button" aria-pressed={!isResume} onClick={()=>setKind('letter')}><Mail size={15} aria-hidden="true"/> Letter preview</button>
      </div>}
    </div>
    <div className="draft-spread">
      <div className="draft-canvas">
        <div className="review-switch">
          <div role="group" aria-label="Choose document template">
            {(['classic','modern','compact'] as const).map(t=><button type="button" key={t} aria-pressed={template===t} onClick={()=>onTemplate(t)}>{t[0].toUpperCase()+t.slice(1)}</button>)}
          </div>
          <div className="zoom-controls" role="group" aria-label="Preview zoom">
            <button type="button" aria-label="Zoom out" disabled={zoom<=80} onClick={()=>setZoom(zoom-20)}><Minus size={16}/></button>
            <button type="button" aria-label="Reset preview zoom" onClick={()=>setZoom(100)}>{zoom}%</button>
            <button type="button" aria-label="Zoom in" disabled={zoom>=160} onClick={()=>setZoom(zoom+20)}><Plus size={16}/></button>
          </div>
        </div>
        <div className={reconfirm?'notice':undefined}>
          <div role="status" aria-atomic="true">{reconfirm && <p>Template changed. Check the new layout and confirm accuracy again before {focus?'downloading':'downloading or applying'}.</p>}</div>
          {reconfirm && <button type="button" onClick={reconfirm}>Go to accuracy check</button>}
        </div>
        <div key={shown} ref={paper} className="paper-frame" tabIndex={0} role="region" aria-label={isResume?'Resume layout':'Letter layout'}>
          <div className={'doc-paper '+shown+' '+template} data-scale={zoom}>{rows?.map(({text,type,gap,changed},i)=>
            <div key={i} className={'doc-'+type+(gap?' gap':'')}>{changed?<span className="revision-ink">{text}</span>:text}</div>)}
            {!rows ? 'Reduce the document to 2,000 lines to preview and export.' : !rows.length && 'Enter text below to preview the document.'}
          </div>
        </div>
        <p className="muted">Single-column template · Page breaks and line wraps may vary in Word.{isResume && added.length>0 && ' Green highlights show new or revised lines in this preview only.'}</p>
      </div>
      <div className="draft-rationale">
        <h3><Sparkles size={19} aria-hidden="true"/> {reference ? edited?'Draft evidence':'Why this changed':'Review your draft'}</h3>
        <p className="muted"><b>Source resume</b> · {name || 'Pasted text'}</p>
        {edited && <p>These sources explain the generated draft. Check your edits against the original.</p>}
        <ClaimCheck resume={original} text={current} allow={allow}/>
        {reference && <>
          <b>Original</b>
          <blockquote>{reference.evidence}</blockquote>
          <b>In the generated drafts</b>
          <p className="revision-note">{reference.change}</p>
          <button type="button" className="open-evidence" onClick={()=>reveal(reference.line)}>
            <FileText size={16}/> Original resume, line {reference.line} <ArrowUpRight size={15}/>
          </button>
        </>}
        {isResume && original.trim() === resume.trim() && <p>Your resume text is unchanged.</p>}
        {draft.changes.length>0 && <ChangeList draft={draft} reveal={reveal}/>}
        {isResume && onUseResume && generatedResume.trim()!==original.trim() &&
          <button type="button" className="version-choice" onClick={chooseVersion}>
            {otherVersion===original?'Use original resume':'Restore tailored resume'}
          </button>}
        {!focus && <button type="button" className="primary document-next" onClick={isResume ? nextDocument : onReviewDetails}>
          {isResume?'Next · Cover letter':'Review details'} <ArrowRight size={17}/>
        </button>}
      </div>
    </div>
    <details ref={comparison}>
      <summary>Compare with the original resume</summary>
      {isResume && !!(added.length || removed.length) && <div className="columns diff">
        <div><b>Original lines</b><pre>{removed.join('\n') || 'No removals'}</pre></div>
        <div><b>Revised lines</b><pre>{added.join('\n') || 'No additions'}</pre></div>
      </div>}
      <div className="columns">
        <div><b>Full original</b><pre>{selectedLine?<>
          {lines.slice(0,selectedLine-1).join('\n')}{selectedLine>1 && '\n'}<mark tabIndex={-1}>{lines[selectedLine-1]}</mark>{selectedLine<lines.length && '\n'}{lines.slice(selectedLine).join('\n')}
        </>:original}</pre></div>
        <div><b>{isResume?'Full revision':'Cover letter'}</b><pre>{current}</pre></div>
      </div>
    </details>
  </section>;
}
