import React, { useDeferredValue, useMemo, useRef, useState } from 'react';
import { FileText } from 'lucide-react';
import { learningLinks } from './lib/learning.mjs';
import { documentLayout } from './lib/document-layout.mjs';
import { criterionLabel, type scoreResume } from './lib/scoring.mjs';
import type { prepareApplication } from './lib/application.mjs';
import './review.css';

type Report = ReturnType<typeof scoreResume>;
type Draft = ReturnType<typeof prepareApplication>;

export function MatchSummary({report,excerpt}:{report:Report|null,excerpt:boolean}) {
  if (!report) return <p className="notice" role="status">Resume edited. Recalculate the match to update the score and evidence.</p>;
  const shared = report.breakdown.filter(item => item.evidence);
  const missing = report.breakdown.filter(item => !item.evidence);
  const learn=learningLinks(missing);
  const required = missing.filter(item => item.mandatory);
  return <section className="match-panel" aria-label="Match report">
    <div className="proof-header"><b>Estimated resume-to-job match score.</b>
      <strong role="status">{report.score === null ? 'Unscored' : report.score + '%'}</strong></div>
    {excerpt && <p>Based on a posting excerpt. Use the full description to check all requirements.</p>}
    {report.score === null && <p>No scorable criteria detected. Check the full posting manually.</p>}
    {!!required.length && <p><b>Required but unverified</b> · {required.map(item=>criterionLabel(item)).join(', ')}</p>}
    {report.total>0 && <p className="match-points">{report.earned} of {report.total} weighted points · {shared.length} of {report.breakdown.length} criteria supported</p>}
    {report.reasons.map(reason=><p key={reason}>{reason}</p>)}
    <div className="match-terms">
      <p><b>Shared terms</b>{shared.map(item=>criterionLabel(item)).join(', ') || 'None detected'}</p>
      <p><b>Missing from your resume or unverified</b>{missing.map(item=>criterionLabel(item)).join(', ') || 'None detected'}</p>
    </div>
    <details>
      <summary>Why this match?</summary>
      <p>Required criteria carry 4 points, other criteria 3 and preferred criteria 1. Each counts once. Only include qualifications you can support. This estimate cannot predict an employer’s ATS decision.</p>
      {report.breakdown.map(item=>{
        const {skill,source,evidence,related,weight,mention}=item;
        return <div className="match-evidence" key={skill}>
          <b>{criterionLabel(item)} · {evidence ? weight : 0}/{weight} · {weight===4?'Required':weight===1?'Preferred':'Relevant'}</b>
          <p><b>Job</b> · {source}</p><p><b>Resume</b> · {evidence || (mention ? 'Mentioned, verify the requirement · '+mention : 'No supporting text found for this requirement')}</p>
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

export function DocumentReview({original,name,draft,edited,template,onTemplate,focus,reconfirm}:{reconfirm?:()=>void,template:Template,onTemplate:(value:Template)=>void,original:string,name:string,draft:Draft,edited:boolean,focus?:'resume'|'letter'}) {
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
  const shown = focus ?? kind;
  const current = shown === 'resume' ? resume : letter;
  const rows = useMemo(()=>current.split(/\r\n?|\n/,2001).length>2000 ? null : documentLayout(current,shown),[current,shown]);
  const added = useMemo(()=>difference(original,resume),[original,resume]);
  const removed = useMemo(()=>difference(resume,original),[original,resume]);
  return <section className="document-review" aria-label="Review documents">
    <p><b>Source resume</b> · {name || 'Pasted text'}</p>
    {edited && <p>Showing your edits. The evidence below describes the generated draft. Verify your changes against the original.</p>}
    {draft.changes.length>0 && <ChangeList draft={draft} reveal={reveal}/>}
    {focus!=='letter' && original.trim() === resume.trim() && <p>The resume text is unchanged. Review the job requirements for other experience you could document.</p>}
    <details ref={comparison}>
      <summary>Compare with the original resume</summary>
      {focus!=='letter' && !!(added.length || removed.length) && <div className="columns diff">
        <div><b>Original lines</b><pre>{removed.join('\n') || 'No removals'}</pre></div>
        <div><b>Revised lines</b><pre>{added.join('\n') || 'No additions'}</pre></div>
      </div>}
      <div className="columns">
        <div><b>Full original</b><pre>{selectedLine?<>
          {lines.slice(0,selectedLine-1).join('\n')}{selectedLine>1 && '\n'}<mark tabIndex={-1}>{lines[selectedLine-1]}</mark>{selectedLine<lines.length && '\n'}{lines.slice(selectedLine).join('\n')}
        </>:original}</pre></div>
        <div><b>{focus==='letter'?'Cover letter':'Full revision'}</b><pre>{focus==='letter'?letter:resume}</pre></div>
      </div>
    </details>
    <div className="review-switch">
      <strong><FileText size={16}/> Document preview</strong>
      {!focus && <div role="group" aria-label="Choose document preview">
        <button aria-pressed={kind==='resume'} onClick={()=>setKind('resume')}>Resume preview</button>
        <button aria-pressed={kind==='letter'} onClick={()=>setKind('letter')}>Letter preview</button>
      </div>}
    </div>
    <div className="review-switch"><strong>Single-column template</strong>
      <div role="group" aria-label="Choose document template">
        {(['classic','modern','compact'] as const).map(t=><button key={t} aria-pressed={template===t} onClick={()=>onTemplate(t)}>{t[0].toUpperCase()+t.slice(1)}</button>)}
      </div>
    </div>
    <div className={reconfirm?'notice':undefined}>
      <div role="status" aria-atomic="true">{reconfirm && <p>Template changed. Check the new layout and confirm accuracy again before {focus?'downloading':'downloading or applying'}.</p>}</div>
      {reconfirm && <button type="button" onClick={reconfirm}>Go to accuracy check</button>}
    </div>
    <div key={shown} className="paper-frame" tabIndex={0} role="region" aria-label={shown==='resume'?'Resume layout':'Letter layout'}>
      <div className={'doc-paper '+shown+' '+template}>{rows?.map(({text,type,gap},i)=>
        <div key={i} className={'doc-'+type+(gap?' gap':'')}>{text}</div>)}
        {!rows ? 'Reduce the document to 2,000 lines to preview and export.' : !rows.length && 'Enter text below to preview the document.'}
      </div>
    </div>
    <p className="muted">Single-column template · Page breaks and line wraps may vary in Word. {focus ? 'Check the final file before sharing.' : 'Edit the drafts below and check all facts.'}</p>
  </section>;
}
