import React, { useDeferredValue, useMemo, useState } from 'react';
import { FileText } from 'lucide-react';
import { documentLayout } from './lib/document-layout.mjs';
import type { scoreResume } from './lib/scoring.mjs';
import type { prepareApplication } from './lib/application.mjs';
import './review.css';

type Report = ReturnType<typeof scoreResume>;
type Draft = ReturnType<typeof prepareApplication>;

export function MatchSummary({report,excerpt}:{report:Report|null,excerpt:boolean}) {
  if (!report) return <p className="notice" role="status">Resume edited. Recalculate the match to update the score and evidence.</p>;
  const shared = report.breakdown.filter(item => item.evidence);
  const missing = report.breakdown.filter(item => !item.evidence);
  const required = missing.filter(item => item.mandatory);
  return <section className="match-panel" aria-label="Match report">
    <div className="proof-header"><b>Estimated resume-to-job match score.</b>
      <strong role="status">{report.score === null ? 'Unscored' : report.score + '%'}</strong></div>
    {excerpt && <p>Based on a posting excerpt. Use the full description to check all requirements.</p>}
    {report.score === null && <p>No scorable criteria detected. Check the full posting manually.</p>}
    {!!required.length && <p><b>Required but unverified</b> · {required.map(item=>item.skill).join(', ')}</p>}
    {report.reasons.length > 0 && <p>{report.reasons.at(-1)}</p>}
    <div className="match-terms">
      <p><b>Shared terms</b>{shared.map(item=>item.skill).join(', ') || 'None detected'}</p>
      <p><b>Missing from your resume or unverified</b>{missing.map(item=>item.skill).join(', ') || 'None detected'}</p>
    </div>
    <details>
      <summary>Why this match?</summary>
      <p>Required criteria carry 4 points, other criteria 3 and preferred criteria 1. Each counts once. Only include qualifications you can support. This estimate cannot predict an employer’s ATS decision.</p>
      {report.breakdown.map(({skill,source,evidence,related,weight})=>
        <div className="match-evidence" key={skill}>
          <b>{skill} · {evidence ? weight : 0}/{weight}</b>
          <p><b>Job</b> · {source}</p><p><b>Resume</b> · {evidence || 'No supporting text found'}</p>
          {!!related.length && <p>Related terms only · {related.join(', ')}</p>}
        </div>)}
    </details>
  </section>;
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

export function DocumentReview({original,name,draft,edited}:{original:string,name:string,draft:Draft,edited:boolean}) {
  const [kind,setKind] = useState<'resume'|'letter'>('resume');
  const resume = useDeferredValue(draft.resumeText);
  const letter = useDeferredValue(draft.letterText);
  const current = kind === 'resume' ? resume : letter;
  const rows = useMemo(()=>current.split(/\r\n?|\n/,2001).length>2000 ? null : documentLayout(current,kind),[current,kind]);
  const added = useMemo(()=>difference(original,resume),[original,resume]);
  const removed = useMemo(()=>difference(resume,original),[original,resume]);
  return <section className="document-review" aria-label="Review documents">
    <p><b>Source resume</b> · {name || 'Pasted text'}</p>
    {edited ? <p>Showing your edits. Verify any changes against the original.</p>
      : draft.changes.length ? <details><summary>What changed in these drafts?</summary>
        <ul>{draft.changes.map(change=><li key={change}>{change}</li>)}</ul></details> : null}
    {original.trim() === resume.trim() && <p>The resume text is unchanged. Review the job requirements for other experience you could document.</p>}
    <details>
      <summary>Compare with the original resume</summary>
      {!!(added.length || removed.length) && <div className="columns diff">
        <div><b>Original lines</b><pre>{removed.join('\n') || 'No removals'}</pre></div>
        <div><b>Revised lines</b><pre>{added.join('\n') || 'No additions'}</pre></div>
      </div>}
      <div className="columns">
        <div><b>Full original</b><pre>{original}</pre></div>
        <div><b>Full revision</b><pre>{resume}</pre></div>
      </div>
    </details>
    <div className="review-switch">
      <strong><FileText size={16}/> DOCX preview</strong>
      <div role="group" aria-label="Choose document preview">
        <button aria-pressed={kind==='resume'} onClick={()=>setKind('resume')}>Resume preview</button>
        <button aria-pressed={kind==='letter'} onClick={()=>setKind('letter')}>Letter preview</button>
      </div>
    </div>
    <div key={kind} className="paper-frame" tabIndex={0} role="region" aria-label={kind==='resume'?'Resume layout':'Letter layout'}>
      <div className={'doc-paper '+kind}>{rows?.map(({text,type,gap},i)=>
        <div key={i} className={'doc-'+type+(gap?' gap':'')}>{text}</div>)}
        {!rows ? 'Reduce the document to 2,000 lines to preview and export.' : !rows.length && 'Enter text below to preview the document.'}
      </div>
    </div>
    <p className="muted">Single-column template · Page breaks and line wraps may vary in Word. Edit the drafts below and check all facts.</p>
  </section>;
}
