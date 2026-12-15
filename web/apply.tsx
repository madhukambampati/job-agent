import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, ClipboardList, Download, FileText, LockKeyhole, Puzzle, X } from 'lucide-react';
import { rankExamples } from './lib/local-rank.mjs';
import { prepareApplication } from './lib/application.mjs';
import { extractResume, exportApplicationDocx } from './lib/documents';
import { download, readLocal } from './lib/local.mjs';
import { safeHttps, isExpired } from './lib/jobs.mjs';
import { DocumentReview, MatchSummary } from './review';
import { scoreResume } from './lib/scoring.mjs';
import { validateApplication } from '../extension/validation.mjs';
import { trackJob, recordReportedOutcome, canSaveMatch, saveReviewMatch } from './lib/track-job.mjs';

export type Version = { id:string, name:string, text:string };
export type ApplicationJob = { title:string, company:string, description?:string, descriptionTruncated?:boolean, source:string, applyUrl:string };
type Props = {
  job:ApplicationJob,
  prepared?:{draft:Draft,score:number|null,onOpen:(score:number|null) => string},
  versions:Version[], base:Version | null, setBase:(resume:Version | null) => void, close:() => void, tracked:boolean
};
type Draft = ReturnType<typeof prepareApplication>;
const docxMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const message = (error:unknown) => error instanceof Error ? error.message : 'Unable to prepare this document.';

export default function Apply({ job, versions, base, setBase, close, tracked, prepared }:Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [input, setInput] = useState(base?.text ?? '');
  const [version, setVersion] = useState(base?.id ?? '');
  const [inputName,setInputName] = useState(base?.name ?? '');
  const [description, setDescription] = useState(job.description ?? '');
  const [name, setName] = useState(() => {
    const profile = readLocal('profile', {}) as Record<string,string>;
    return profile.name || [profile.givenName, profile.familyName].filter(Boolean).join(' ');
  });
  const [draft, setDraft] = useState<Draft | null>(prepared?.draft ?? null);
  const ranking = useRef<AbortController | null>(null);
  const [rankingStatus,setRankingStatus] = useState('');
  const [ranked,setRanked] = useState(false);
  const [approved, setApproved] = useState(false);
  const [transfer, setTransfer] = useState<{ packet:string, expires:number } | null>(null);
  useEffect(() => {
    if (!transfer) return;
    const expire = () => { if (Date.now() >= transfer.expires) setTransfer(null); };
    const timer = setTimeout(expire, Math.max(0,transfer.expires - Date.now()));
    document.addEventListener('visibilitychange', expire);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', expire); };
  }, [transfer]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [inTracker, setInTracker] = useState(tracked);
  const [trackMessage, setTrackMessage] = useState('');
  const [opened,setOpened] = useState(false);
  const [outcome,setOutcome] = useState('');
  const [reported,setReported] = useState(false);
  const [report,setReport] = useState<ReturnType<typeof scoreResume> | null>(() =>
    prepared ? scoreResume(input, description, job.title) : null);
  function currentScore() {
    if (!draft) return null;
    if (report) return report.score;
    const latest = scoreResume(draft.resumeText,description,job.title);
    setReport(latest);
    return latest.score;
  }
  const resumeName = inputName || versions.find(v => v.id === version)?.name || '';
  const sourceUrl = safeHttps(job.applyUrl);
  function track() {
    const state = draft ? 'Ready for review' : 'Preparing application';
    const match = currentScore();
    const outcome = trackJob(job, state, resumeName, match !== null ? String(match) : '');
    setInTracker(outcome !== 'error');
    setTrackMessage(outcome === 'error' ? sourceUrl.length > 400
      ? 'This link is too long for the tracker. Use a job link under 400 characters or leave it blank.'
      : 'Could not save this job. Check your browser storage and job link.'
      : outcome === 'exists' ? 'This job is already in your tracker.' : 'Added to your tracker as “' + state + '”.');
  }
  function generate(text:string, id:string, fileName=inputName) {
    revokeApproval(); setRanked(false); setRankingStatus('');
    try {
      if (!description.trim()) throw new Error('Paste the job description so the draft can reflect the role.');
      const result = prepareApplication({ resume:text, description, title:job.title, company:job.company, name });
      setDraft(result); setDirty(false);
      setReport(scoreResume(text, description, job.title));
      setBase({id, name:versions.find(v => v.id === id)?.name ?? fileName, text});
      if (dialog.current) dialog.current.scrollTop = 0;
    } catch (cause) { setError(message(cause)); }
  }
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    if (!prepared && base?.text && description.trim()) generate(base.text, base.id);
    return () => { ranking.current?.abort(); element.close(); };
  }, []);
  async function chooseEvidence() {
    if (!draft || dirty || busy || ranking.current) return;
    const controller = new AbortController();
    ranking.current = controller;
    setBusy(true); revokeApproval(); setRankingStatus('Choosing work examples on this device…');
    try {
      const order = ranked ? undefined : await rankExamples(draft.candidates,description,controller.signal);
      if (controller.signal.aborted) return;
      const next = prepareApplication({resume:input,description,title:job.title,company:job.company,name},order);
      const unchanged = next.letterText === draft.letterText && next.resumeText === draft.resumeText;
      setDraft(next); setRanked(!ranked);
      setReport(scoreResume(input,description,job.title));
      setRankingStatus(ranked ? 'Standard drafts restored.' : unchanged
        ? 'The on-device model chose the same examples. Your drafts are unchanged.'
        : 'On-device AI selected the work examples. Check the revised summary and letter.');
    } catch {
      if (!controller.signal.aborted) setRankingStatus('On-device AI is unavailable or could not choose examples. Your standard drafts are unchanged.');
    } finally {
      ranking.current = null; setBusy(false);
    }
  }
  function revokeApproval() {
    setApproved(false); setTransfer(null); setStatus(''); setError('');
  }
  function confirmDiscard() {
    return !dirty || window.confirm('Discard edits to these two drafts? Download them first to keep a copy.');
  }
  function exit() { if (confirmDiscard()) close(); }
  async function importFile(file?:File) {
    if (!file) return;
    setBusy(true); setError('');
    try {
      const text = await extractResume(file);
      if (!dialog.current?.open) return;
      setInput(text); setVersion(''); setInputName(file.name);
      if (description.trim()) generate(text,'',file.name);
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }
  function revise(change:Partial<Draft>) {
    if (!draft) return;
    setDraft({ ...draft, ...change }); revokeApproval(); setDirty(true); setRankingStatus('');
    if (change.resumeText !== undefined) setReport(null);
  }
  async function save(kind:'resume'|'letter'|'application'|'transfer') {
    if (!approved || !draft || busy) return;
    setBusy(true); setError(''); setStatus('');
    const filename = job.title.toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,55).replace(/^-|-$/g,'') || 'application';
    try {
      if (kind === 'application' || kind === 'transfer') {
        const packet = { version:1, kind:'careerkit-application', title:job.title, company:job.company, sourceUrl,
          resumeText:draft.resumeText.trim(), letterText:draft.letterText.trim() };
        validateApplication(packet);
        if (kind === 'transfer') {
          if (location.origin === import.meta.env.CAREERKIT_SITE) setTransfer({ packet:JSON.stringify(packet), expires:Date.now()+60_000 });
          return;
        }
        download(filename + '-careerkit.json',JSON.stringify(packet),'application/json');
        setStatus('On the permitted employer form, open CareerKit and import this JSON. Review each field before filling. Keep the file private.');
      } else {
        const blob = await exportApplicationDocx(kind === 'resume' ? draft.resumeText : draft.letterText,kind);
        download(filename + '-' + (kind === 'resume' ? 'resume' : 'cover-letter') + '.docx',blob,docxMime);
      }
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }
  return <dialog ref={dialog} className="apply-sheet" spellCheck={false} aria-labelledby="apply-title" onCancel={event => {event.preventDefault(); exit();}}>
    <div className="sheet-head">
      <div><span className="eyebrow"><LockKeyhole size={14}/> {draft ? 'Review application' : 'Prepare application'}</span>
        <h2 id="apply-title">{job.title}</h2><strong>{job.company}</strong></div>
      <button className="icon" aria-label="Close application" onClick={exit}><X size={19}/></button>
    </div>
    {tracked && !prepared && <p role="status" className="notice">This job is already in your tracker. Check its status before applying again.</p>}
    {!draft ? <>
      <p>Use your resume to draft a single-column resume and cover letter for this job.</p>
      <fieldset disabled={busy}>
        {!!versions.length && <label>Saved resume<select value={version} onChange={e => {
          const selected = versions.find(v => v.id === e.target.value);
          setInput(selected?.text ?? ''); setVersion(e.target.value); setInputName(selected?.name ?? '');
          if (selected && description.trim()) generate(selected.text, selected.id);
        }}><option value="">Choose a saved version</option>{versions.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}</select></label>}
        <label className="file-pick"><FileText size={17}/> Import your resume <small>PDF, DOCX or TXT · up to 5 MB</small>
          <input type="file" accept=".pdf,.docx,.txt" onChange={e => { void importFile(e.target.files?.[0]); e.target.value=''; }}/></label>
        <label>Standard resume<textarea placeholder="Or paste your resume here" rows={5} maxLength={100000} value={input} onChange={e => { setVersion(''); setInputName(''); setInput(e.target.value); }}/></label>
        <label>Sign the cover letter as (optional)<input value={name} maxLength={240} onChange={e => setName(e.target.value)}/></label>
        <details open={!job.description || job.descriptionTruncated}><summary>Job description {job.descriptionTruncated && '· excerpt only'}</summary>
          <label>Replace with the full description if needed<textarea rows={6} maxLength={100000} value={description} onChange={e => setDescription(e.target.value)}/></label></details>
        <p className="muted">Your resume stays on this device. Reload to clear any unsaved text.</p>
        <button className="primary" disabled={!input.trim() || !description.trim()} onClick={() => generate(input,version)}>Prepare both documents</button>
        {base && <button onClick={() => {setBase(null); setInput(''); setVersion(''); setInputName('');}}>Forget session resume</button>}
      </fieldset>
    </> : <>
      <div className="actions">
        {!prepared && <button disabled={busy} onClick={() => { if (confirmDiscard()) {setDraft(null);setTransfer(null);setDirty(false);setStatus('');setError('');} }}>Change resume or job description</button>}
        <button disabled={busy} onClick={() => setReport(scoreResume(draft.resumeText, description, job.title))}>Recalculate match</button>
      </div>
      <MatchSummary report={report} excerpt={!!job.descriptionTruncated && description === job.description}/>
      {draft.candidates.length >= 2 && !dirty && <details className="local-rank">
        <summary>Optional on-device AI · Choose work examples</summary>
        <p>Let Chrome’s built-in English model pick two examples from your resume for the summary and letter. It reads only the matching examples and a posting excerpt on this device. No downloads or cloud processing.</p>
        <button disabled={busy} onClick={()=>void chooseEvidence()}>{ranked ? 'Restore standard drafts' : 'Use on-device AI'}</button>
        {rankingStatus && <p role="status">{rankingStatus}</p>}
      </details>}
      <DocumentReview original={input} name={resumeName} draft={draft} edited={dirty}/>
      <div className="columns">
        <label>Tailored resume<textarea readOnly={busy} rows={14} maxLength={100000} value={draft.resumeText} onChange={e => revise({ resumeText:e.target.value })}/></label>
        <label>Cover letter<textarea readOnly={busy} rows={14} maxLength={12000} value={draft.letterText} onChange={e => revise({ letterText:e.target.value })}/></label>
      </div>
      <label className="check"><input type="checkbox" checked={approved} disabled={busy || !draft.resumeText.trim() || !draft.letterText.trim()} onChange={e => {setTransfer(null); setApproved(e.target.checked);}}/><Check size={15}/> I reviewed both documents and confirm they are accurate.</label>
      <div className="actions">
        <button disabled={busy || !approved} onClick={() => void save('resume')}><Download size={15}/> Resume DOCX</button>
        <button disabled={busy || !approved} onClick={() => void save('letter')}><Download size={15}/> Cover letter DOCX</button>
        {sourceUrl && location.origin === import.meta.env.CAREERKIT_SITE && <button className="primary" disabled={busy || !approved} onClick={() => void save('transfer')}><Puzzle size={15}/> Share with extension</button>}
        {sourceUrl && <button disabled={busy || !approved} onClick={() => void save('application')}><Puzzle size={15}/> Export for extension</button>}
      </div>
      {transfer && approved && <div className="notice">
        <div className="share-summary"><strong>{job.title} · {job.company}</strong>
          <span>Sharing ends at <time dateTime={new Date(transfer.expires).toISOString()}>{new Date(transfer.expires).toLocaleTimeString()}</time></span>
        </div>
        <div hidden inert aria-hidden="true"><textarea hidden readOnly autoComplete="off" aria-hidden="true" id="careerkit-approved-application" data-expires={transfer.expires} value={transfer.packet}/></div>
        <p role="status">For the next minute, open the extension on this tab and choose <strong>Import from CareerKit</strong>. Check the job details and confirm to keep a copy in the extension session.</p>
        <button onClick={() => setTransfer(null)}>End sharing</button>
      </div>}
      {sourceUrl && <p className="muted">Only share the extension file with CareerKit. Use DOCX files for manual uploads.</p>}
    </>}
    {busy && !ranking.current && <p role="status">Processing on this device…</p>}{error && <p role="alert">{error}</p>}{status && <p role="status">{status}</p>}
    {prepared && <div className="auto-handoff">
      <p>Open {job.source} and add this job to Tracker as Ready for review. If a job board opens, follow its application link to the employer. Opening the posting shares no documents. You submit on the employer’s site.</p>
      {opened ? <a className="tracked" href="/application-tracker/">In Tracker · Update status</a>
        : <button className="primary" disabled={!sourceUrl || !approved || busy || isExpired(job)} onClick={() => {
          if (!approved || opened || !draft || !sourceUrl || isExpired(job)) return;
          const problem = prepared.onOpen(currentScore());
          if (problem) { setError(problem); return; }
          setOpened(true);
          const a = document.createElement('a');
          a.href = sourceUrl; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.click();
        }}>Open posting &amp; track <ArrowUpRight size={16}/></button>}
      {opened && <>
        {!reported && <div className="actions">
          <label>What happened on the employer site?
            <select value={outcome} onChange={e => setOutcome(e.target.value)}>
              <option value="">Still reviewing</option>
              <option value="confirmed">I saw confirmation from the employer</option>
              <option value="unverified">I submitted but cannot verify receipt</option>
            </select>
          </label>
          <button disabled={!outcome} onClick={() => {
            if (!recordReportedOutcome(sourceUrl,outcome)) {setError('Check Tracker. This record has changed or cannot be saved.');return;}
            setReported(true); setError('');
          }}>Save outcome</button>
        </div>}
        {reported && <p role="status">You recorded this application as {outcome === 'confirmed' ? 'Applied' : 'Submission unverified'}.</p>}
        <button onClick={exit}>Back to queue</button>
      </>}
    </div>}
    <div className="sheet-foot">
      {!prepared && !inTracker && <button disabled={busy} onClick={track}><ClipboardList size={15}/> Track application</button>}
      {!prepared && draft && inTracker && report?.score != null && canSaveMatch(job,resumeName) &&
        <button disabled={busy} onClick={()=>{
          setTrackMessage(saveReviewMatch(job,resumeName,report.score)
            ? 'Saved the match and resume name. Tracker status is unchanged.'
            : 'Check Tracker. The record changed or could not be saved.');
        }}>Save match to Tracker</button>}
      {trackMessage && <p role="status" className="muted">{trackMessage}</p>}
      {!sourceUrl && <p className="muted">Upload the reviewed documents on the employer’s site.</p>}
      {!prepared && sourceUrl && !isExpired(job) && <a className="primary" href={sourceUrl} target="_blank" rel="noopener noreferrer">View on {job.source} <ArrowUpRight size={16}/></a>}
    </div>
    {!prepared && sourceUrl && <p className="muted">Follow the application link on the posting if it opens a job board. Review and submit on the employer’s site.</p>}
  </dialog>;
}
