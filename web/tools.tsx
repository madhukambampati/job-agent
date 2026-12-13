import React, { useState } from 'react';
import { ArrowUpRight, FileText, Shield } from 'lucide-react';
import { clearCareerKit, csvCell, download, readLocal, saveLocal } from './lib/local.mjs';
import { extractResume, exportDocx } from './lib/documents';
import { scoreResume } from './lib/scoring.mjs';
import { reorderResume, splitResume } from './lib/resume-editor.mjs';
import { resumeSections } from './lib/resume-text';
import { estimateEnglandPay, taxYear } from './lib/tax.mjs';
import { safeHttps } from './lib/jobs.mjs';
import { getCalendarMonth, localDateKey } from './lib/calendar.mjs';
import { getLocalFeedback } from './lib/interview-ai.mjs';

const initialResume = 'Summary\n\nExperience\n\nSkills\n\nEducation\n';
function Resume() {
  const [text, setText] = useState('');
  const [template, setTemplate] = useState('professional');
  const [sectionName, setSectionName] = useState('');
  const [posting, setPosting] = useState(() => {
    try { return sessionStorage.getItem('careerkit:job-description') ?? ''; } catch { return ''; }
  });
  const [baseline, setBaseline] = useState('');
  const [jobTitle, setJobTitle] = useState(() => {
    try { return sessionStorage.getItem('careerkit:job-title') ?? ''; } catch { return ''; }
  });
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [report, setReport] = useState<ReturnType<typeof scoreResume> | null>(null);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [selector, setSelector] = useState('');
  const [versions, setVersions] = useState<any[]>(() => readLocal('resumes', []));
  const [name, setName] = useState('');
  const sections = resumeSections(text);
  const blocks = splitResume(text);
  const emptySections = ['SUMMARY','EXPERIENCE','SKILLS','EDUCATION'].filter(title => !sections.some(section => section.title === title && section.lines.length));
  async function importFile(file: File | undefined) {
    if (!file) return;
    setLoading(true); setMessage('');
    try {
      const value = await extractResume(file);
      setText(value); setBaseline(''); setReport(null); setSuggestion(null);
      setMessage('Resume imported into this session.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not read this file.');
    } finally { setLoading(false); }
  }
  function saveVersion() {
    const next = [{ id: crypto.randomUUID(), name: name.trim(), text }, ...versions].slice(0, 20);
    if (!saveLocal('resumes', next)) { setMessage('Browser storage is full or unavailable.'); return; }
    setVersions(next); setMessage('Version saved on this device.'); setName('');
  }
  const originalScore = baseline && posting ? scoreResume(baseline, posting).score : null;
  return <><PageHead title="Resume Tools" description="Write, import, and compare a resume on your device. Your edits stay in this session until you save a version."/>
    <div className="columns">
      <section className="panel"><h2>Resume editor</h2><div className="actions">
        <label>Import PDF, DOCX, or text<input type="file" accept=".pdf,.docx,.txt" disabled={loading} onChange={event => { void importFile(event.target.files?.[0]); event.target.value = ''; }}/></label>
        <label>Resume template<select value={template} onChange={event => setTemplate(event.target.value)}><option value="professional">Professional</option><option value="project">Project-focused</option></select></label>
        <button onClick={() => { if (text.trim() && !confirm('Replace the current editor text with a blank template?')) return; setText(template === 'project' ? 'Summary\n\nProjects\n\nSkills\n\nExperience\n\nEducation\n' : initialResume); setBaseline(''); setReport(null); setSuggestion(null); }}>Use blank template</button>
      </div>
      <label>Resume text<textarea maxLength={100000} rows={17} value={text} onChange={event => { setText(event.target.value); setReport(null); setSuggestion(null); setMessage(''); }}/></label>
      <details><summary>Manage sections</summary>
        {blocks.slice(1).map((block,index) => <div className="actions" key={index}><strong>{block.heading}</strong>
          <button aria-label={'Move ' + block.heading + ' up'} disabled={index === 0} onClick={() => { setText(reorderResume(text,index + 1,-1)); setReport(null); setSuggestion(null); }}>Move up</button>
          <button aria-label={'Move ' + block.heading + ' down'} disabled={index === blocks.length - 2} onClick={() => { setText(reorderResume(text,index + 1,1)); setReport(null); setSuggestion(null); }}>Move down</button></div>)}
        <div className="actions"><label>New section name<input aria-describedby="section-name-hint" value={sectionName} maxLength={48} onChange={event => setSectionName(event.target.value)}/><small id="section-name-hint">Headings are uppercase. {sectionName.length}/48 characters.</small></label>
          <button disabled={!/^[\p{L}][\p{L} /&-]{2,47}$/u.test(sectionName.trim()) || text.length > 99_945} onClick={() => { setText(text.trimEnd() + '\n\n' + sectionName.trim().toUpperCase() + '\n'); setSectionName(''); setReport(null); setSuggestion(null); }}>Add section</button></div>
      </details>
      <div className="actions">
        <button disabled={!text.trim()} onClick={() => {
          const normalized = text.split('\n').map(line => line.trim().replace(/^[-–*]\s+/, '• ')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
          setSuggestion(normalized === text ? null : normalized);
          setMessage(normalized === text ? 'No spacing or bullet changes suggested.' : '');
        }}>Suggest formatting edits</button>
        <button disabled={!text.trim()} onClick={() => download('resume.txt', text, 'text/plain')}>Export text</button>
        <button disabled={!text.trim()} onClick={async () => { try { download('resume.docx', await exportDocx(text), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'); } catch { setMessage('Word export failed.'); } }}>Export DOCX</button>
        <button disabled={!text.trim()} onClick={() => window.print()}>Print / save PDF</button>
      </div>
      {suggestion !== null && <div><h3>Review formatting suggestion</h3><pre>{suggestion}</pre><div className="actions"><button onClick={() => { if (!baseline) setBaseline(text); setText(suggestion); setSuggestion(null); setReport(null); }}>Apply suggestion</button><button onClick={() => setSuggestion(null)}>Discard suggestion</button></div></div>}
      <div className="actions"><label>Version name<input maxLength={80} value={name} onChange={event => setName(event.target.value)}/></label><button disabled={!name.trim() || !text.trim()} onClick={saveVersion}>Save version</button></div>
      {!!versions.length && <div className="actions"><label>Saved version<select value={selector} onChange={event => setSelector(event.target.value)}><option value="">Select version</option>{versions.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <button disabled={!selector} onClick={() => { const version = versions.find(item => item.id === selector); if (version) { setText(version.text); setBaseline(''); setReport(null); setSuggestion(null); setMessage(''); } }}>Load</button>
        <button disabled={!selector} onClick={() => { if (!confirm('Delete this saved resume version?')) return; const next = versions.filter(item => item.id !== selector); if (saveLocal('resumes', next)) { setVersions(next); setSelector(''); } }}>Delete version</button></div>}
      <p role="status">{loading ? 'Reading the file locally…' : message}</p></section>
      <section className="panel"><h2>Resume match checker</h2><label>Job title (optional)<input value={jobTitle} maxLength={180} onChange={event => { setJobTitle(event.target.value); setReport(null); }}/></label><label>Job description<textarea maxLength={50000} rows={8} value={posting} onChange={event => { setPosting(event.target.value); setReport(null); }}/></label>
      <div className="actions"><button className="primary" disabled={!text.trim() || !posting.trim()} onClick={() => setReport(scoreResume(text, posting, jobTitle))}>Calculate match</button><button disabled={!text.trim()} onClick={() => setBaseline(text)}>Set comparison baseline</button></div>
      {report && <div aria-live="polite"><h3>Estimated resume-to-job match score</h3><p className="score">{report.score === null ? 'Insufficient comparable skills' : report.score + '%'}</p>
        {originalScore !== null && <p>Baseline score {originalScore}%</p>}
        <ul>{report.breakdown.map(item => <li key={item.skill}><strong>{item.skill}</strong> ({item.required ? 'required or unspecified' : 'preferred'}) · {item.evidence ? 'Found in resume' : 'Not found in resume'}{item.evidence && <div className="muted">{item.evidence}</div>}{item.related.length > 0 && <div className="muted">Related resume terms · {item.related.join(', ')}</div>}</li>)}</ul>
        {!!jobTitle && <p><strong>Exact title found in resume</strong> · {report.titleEvidence || 'No exact title mention found'}</p>}
        {!!report.qualifications.length && <><h4>Qualifications for manual verification</h4><ul>{report.qualifications.map(item => <li key={item}>{item}</li>)}</ul></>}
        <p>Each detected skill counts once. Required or unspecified skills have weight 3. Preferred skills have weight 1. Related terms and job title checks are shown for review. Employers use their own criteria and screening tools.</p>
        <p>For terms absent from the resume, add a concrete example only if the skill reflects work you have done. Use the original document to verify dates, qualifications, and results.</p>
      </div>}
      {text.trim() && <><h3>Formatting checks</h3><p>{emptySections.length ? 'Optional sections to review: ' + emptySections.join(', ') : 'All four standard sections contain text.'}</p>
        {text.split('\n').some(line => line.length > 250) && <p>Review long lines for readable bullets and spacing.</p>}</>}
      {baseline && <details><summary>Original resume text</summary><pre>{baseline}</pre></details>}
      </section>
    </div>
    <section className="panel print-resume"><h2>Resume preview</h2><pre>{text || 'Your resume preview appears here as you type.'}</pre></section>
  </>;
}

const statuses = ['Saved', 'Interested', 'Preparing application', 'Ready for review', 'Applied', 'Submission unverified', 'Recruiter contacted', 'Assessment', 'Interview scheduled', 'Interview completed', 'Offer received', 'Rejected', 'Withdrawn', 'Closed'];
const dateFields = ['date','interview','followup'];
const firstTrackerDate = '1900-01-01';
const lastTrackerDate = '2100-12-31';
const dateHelp = 'Use a date with a four-digit year from 1900 to 2100.';
function validTrackerDate(value: string) {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < firstTrackerDate || value > lastTrackerDate) return false;
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}
const trackerFields = ['title','company','country','url','resume','date','interview','followup','notes','status','score','sponsorship','recruiter','offer'] as const;
const blank = { title:'', company:'', country:'', url:'', resume:'', date:'', interview:'', followup:'', notes:'', status:'Saved', score:'', sponsorship:'', recruiter:'', offer:'' };
const labels = { title:'Job title', company:'Company', country:'Country', url:'Application link', resume:'Resume version', date:'Application date', interview:'Interview date', followup:'Follow-up date', notes:'Notes', status:'Status', score:'Estimated match (%)', sponsorship:'Visa sponsorship', recruiter:'Recruiter contact', offer:'Offer details' };
const identity = (record: typeof blank) => [record.company, record.title, record.country ?? ''].map(value => value.trim().toLowerCase().replace(/\s+/g, ' ')).join('|');

function Tracker() {
  const [records, setRecords] = useState<any[]>(() => readLocal('tracker', []));
  const [draft, setDraft] = useState(() => {
    try {
      const handoff = JSON.parse(sessionStorage.getItem('careerkit:tracker-draft') ?? 'null');
      sessionStorage.removeItem('careerkit:tracker-draft');
      return handoff ? { ...blank, title: handoff.title, company: handoff.company, country: handoff.country, url: handoff.url, sponsorship: handoff.sponsorship ?? '' } : blank;
    } catch { return blank; }
  });
  const [edit, setEdit] = useState('');
  const [query, setQuery] = useState('');
  const [view, setView] = useState('Table');
  const [status, setStatus] = useState('');
  const [monthOffset, setMonthOffset] = useState(0);
  const today = new Date();
  const month = getCalendarMonth(today.getFullYear(), today.getMonth() + monthOffset);
  const todayKey = localDateKey(today);
  const [message, setMessage] = useState('');
  function replace(next: any[]) {
    if (!saveLocal('tracker', next)) { setMessage('Local storage is unavailable or full.'); return false; }
    setRecords(next); return true;
  }
  const visible = records.filter(item => (!status || item.status === status) && (item.title + ' ' + item.company + ' ' + item.country).toLowerCase().includes(query.toLowerCase()));
  const calendar = visible.flatMap(item => [['Interview', item.interview], ['Follow-up', item.followup]].filter(([, date]) => date).map(([kind, date]) => ({ kind, date, item }))).sort((a,b) => a.date.localeCompare(b.date));
  const due = calendar.filter(event => event.date === todayKey);
  const editor = (item: any) => { setDraft({ ...blank, ...item }); setEdit(item.id); document.getElementById('tracker-editor')?.scrollIntoView(); };
  return <><PageHead title="Application Tracker" description="Manage applications, interviews, and follow-ups in this browser."/>
    <section className="panel" id="tracker-editor"><h2>{edit ? 'Edit application' : 'Add an application'}</h2>
      <form onSubmit={event => { event.preventDefault();
        if (!draft.title.trim() || !draft.company.trim()) { setMessage('Enter a job title and company.'); return; }
        if (dateFields.some(field => !validTrackerDate(draft[field as 'date' | 'interview' | 'followup']))) { setMessage(dateHelp); return; }
        if (draft.url.trim() && !safeHttps(draft.url)) { setMessage('Enter an HTTPS application link or leave it blank.'); return; }
        if (records.some(item => item.id !== edit && (identity(item) === identity(draft) || (draft.url && safeHttps(item.url) === safeHttps(draft.url))))) { setMessage('An application for this job already exists.'); return; }
        const item = { ...draft, url:safeHttps(draft.url), id: edit || crypto.randomUUID() };
        if (replace(edit ? records.map(record => record.id === edit ? item : record) : [...records, item])) { setDraft(blank); setEdit(''); setMessage('Application saved.'); try { sessionStorage.removeItem('careerkit:tracker-draft'); } catch {} }
      }}><div className="fields">{trackerFields.map(field => <label key={field}>{labels[field]}{field === 'status' ? <select value={draft[field]} onChange={event => setDraft({ ...draft, status: event.target.value })}>{statuses.map(value => <option key={value}>{value}</option>)}</select> : <input maxLength={field === 'notes' ? 4000 : 400} type={['date','interview','followup'].includes(field) ? 'date' : field === 'url' ? 'url' : field === 'score' ? 'number' : 'text'} required={['title', 'company'].includes(field)} min={field === 'score' ? 0 : dateFields.includes(field) ? firstTrackerDate : undefined} max={field === 'score' ? 100 : dateFields.includes(field) ? lastTrackerDate : undefined} value={draft[field]} onChange={event => setDraft({ ...draft, [field]: event.target.value })}/>}</label>)}</div>
      <div className="actions"><button className="primary">Save application</button>{edit && <button type="button" onClick={() => { setDraft(blank); setEdit(''); }}>Cancel editing</button>}</div></form></section>
    {!!due.length && <section className="panel"><h2>Due today</h2><ul>{due.map(({ kind, item }) => <li key={kind + item.id}><button onClick={() => editor(item)}>{kind} · {item.title}</button></li>)}</ul><p>These reminders appear when the tracker is open.</p></section>}
    <section className="panel"><h2>{records.length} {records.length === 1 ? 'application' : 'applications'}</h2>
      <div className="actions"><label>Search records<input value={query} onChange={event => setQuery(event.target.value)}/></label>
      <label>Filter status<select value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option>{statuses.map(value => <option key={value}>{value}</option>)}</select></label>
      {['Table', 'Board', 'Calendar'].map(value => <button key={value} aria-pressed={view === value} onClick={() => setView(value)}>{value}</button>)}</div>
      {view === 'Table' && <div className="tracker-table"><table><thead><tr><th>Job title</th><th>Company</th><th>Status</th><th>Follow-up</th><th>Actions</th></tr></thead><tbody>{visible.map(item => <tr key={item.id}><td><span className="mobile-cell-label">Job title</span>{item.title}</td><td><span className="mobile-cell-label">Company</span>{item.company}</td><td><span className="mobile-cell-label">Status</span>{item.status}</td><td><span className="mobile-cell-label">Follow-up</span>{item.followup}</td><td className="tracker-actions"><button onClick={() => editor(item)}>Edit</button> <button onClick={() => { if (confirm('Delete this application?')) replace(records.filter(record => record.id !== item.id)); }}>Delete</button></td></tr>)}</tbody></table></div>}
      {view === 'Board' && <div className="board">{statuses.filter(value => visible.some(item => item.status === value)).map(value => <section key={value}><h3>{value}</h3>{visible.filter(item => item.status === value).map(item => <p key={item.id}><button onClick={() => editor(item)}>{item.title} · {item.company}</button></p>)}</section>)}</div>}
      {view === 'Calendar' && <div className="scroll"><div className="actions"><button onClick={() => setMonthOffset(offset => offset - 1)}>Previous month</button><h3>{month.heading}</h3><button onClick={() => setMonthOffset(offset => offset + 1)}>Next month</button></div>
        <div className="calendar">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day => <strong key={day}>{day}</strong>)}
          {month.days.map((day,index) => <div key={index} className="calendar-day">{day && <><time dateTime={day.date}>{day.day}</time>
            {calendar.filter(event => event.date === day.date).map(({ kind, item }) => <button key={kind + item.id} onClick={() => editor(item)}>{kind} · {item.title}</button>)}</>}</div>)}
        </div></div>}
      {!visible.length && <p>No applications match this view.</p>}
      {view === 'Calendar' && !!visible.length && !calendar.length && <p>No interview or follow-up dates in these records.</p>}
      <div className="actions">
        <button onClick={() => download('careerkit-applications.csv', [trackerFields.join(','), ...records.map(item => trackerFields.map(field => csvCell(item[field])).join(','))].join('\r\n'), 'text/csv')}>Export CSV</button>
        <button onClick={() => download('careerkit-applications.json', JSON.stringify({ version:1, records }, null, 2), 'application/json')}>Backup JSON</button>
        <label>Restore JSON<input type="file" accept=".json" onChange={async event => {
          const file = event.target.files?.[0]; event.target.value = ''; if (!file) return;
          try {
            if (file.size > 2_000_000) throw new Error();
            const backup = JSON.parse(await file.text());
            if (backup.version !== 1 || !Array.isArray(backup.records) || backup.records.length > 3000) throw new Error();
            const seen = new Set();
            const links = new Set();
            const next = backup.records.map((item: any, index: number) => {
              const fail = (message: string) => { throw new Error('Record ' + (index + 1) + '. ' + message); };
              if (!item || typeof item !== 'object' || Array.isArray(item)) fail('Each record must be an object.');
              const score = item.score == null ? '' : typeof item.score === 'number' ? String(item.score) : item.score;
              if (typeof score !== 'string' || (score.trim() && (!/^\d+(?:\.\d+)?$/.test(score.trim()) || Number(score) > 100))) {
                fail('Estimated match (%) must be blank or a number between 0 and 100.');
              }
              for (const field of trackerFields) {
                const value = field === 'score' ? score : item[field];
                if (value === undefined && !['title','company','status'].includes(field)) continue;
                if (typeof value !== 'string') fail(labels[field] + ' must be text.');
                const limit = field === 'notes' ? 4000 : 400;
                if (dateFields.includes(field) && !validTrackerDate(value)) fail(labels[field] + '. ' + dateHelp);
                if (value.length > limit) fail(labels[field] + ' exceeds ' + limit + ' characters.');
              }
              if (!item.title.trim() || !item.company.trim()) fail('Job title and company are required.');
              if (!statuses.includes(item.status)) fail('Choose a valid application status.');
              const link = safeHttps(item.url);
              if (item.url?.trim() && !link) fail('Backup contains unsafe application links. Use HTTPS links or leave them blank.');
              if (seen.has(identity(item)) || (link && links.has(link))) fail('This application duplicates an earlier record.');
              if (link) links.add(link);
              seen.add(identity(item));
              return { ...Object.fromEntries(trackerFields.map(field => [field, field === 'url' ? link : field === 'score' ? score.trim() : item[field] ?? ''])), id: crypto.randomUUID() };
            });
            if (confirm('Replace all current application records with this backup?') && replace(next)) { setDraft(blank); setEdit(''); setMessage('Backup restored.'); }
          } catch (error) { setMessage(error instanceof Error && /^Record \d+\. /.test(error.message) ? error.message : 'This backup is invalid or exceeds the import limit.'); }
        }}/></label>
        <label>Import extension outcomes<input type="file" accept=".json" onChange={async event => {
          const file = event.target.files?.[0]; event.target.value = ''; if (!file) return;
          try {
            if (file.size > 300_000) throw new Error();
            const backup = JSON.parse(await file.text());
            if (backup.version !== 1 || backup.kind !== 'careerkit-extension-outcomes' || !Array.isArray(backup.outcomes) || backup.outcomes.length > 300) throw new Error();
            const next = [...records];
            let matches = 0;
            const seen = new Set();
            for (const outcome of backup.outcomes) {
              if (!outcome || typeof outcome.url !== 'string' || typeof outcome.title !== 'string' || !safeHttps(outcome.url) || !['confirmed','unverified'].includes(outcome.status)) throw new Error();
              const index = next.findIndex(item => item.url && safeHttps(item.url) === safeHttps(outcome.url));
              if (index < 0 || seen.has(index)) continue;
              seen.add(index);
              const item = next[index];
              if (!['Saved','Interested','Preparing application','Ready for review','Submission unverified'].includes(item.status)) continue;
              next[index] = { ...item, status: outcome.status === 'confirmed' ? 'Applied' : 'Submission unverified' };
              matches++;
            }
            if (!matches) { setMessage('No matching tracker records could be updated. Match the exact application URL first.'); return; }
            if (confirm('Update ' + matches + ' matching tracker application status(es)?') && replace(next)) setMessage('Extension outcomes imported.');
          } catch { setMessage('This extension outcome file is invalid or exceeds the import limit.'); }
        }}/></label>
        <button onClick={() => { if (confirm('Delete every saved application from this browser?') && replace([])) { setDraft(blank); setEdit(''); } }}>Clear records</button>
      </div><p role="status">{message}</p>
    </section>
  </>;
}

const roles: Record<string, string[]> = {
  'Software development': ['How would you diagnose a slow endpoint?', 'Describe a code review that changed your approach.'],
  'QA and automation testing': ['How would you isolate a flaky browser test?', 'How would you decide which cases belong in a smoke suite?'],
  'Cloud computing': ['How would you design recovery for a regional outage?', 'How would you estimate capacity for a new service?'],
  'DevOps': ['How would you plan a safe rollback?', 'How do you choose actionable service alerts?'],
  'Data engineering': ['How do you handle late data or duplicate events?', 'Design checks for a schema change.'],
  'Cybersecurity': ['How would you prioritize remediation after an audit?', 'How would you communicate a suspected incident?'],
  'Business analysis': ['How do you resolve conflicting stakeholder requirements?', 'Describe criteria for accepting a new workflow.'],
  'Project management': ['What would you do if a critical dependency slips?', 'How do you communicate risk to sponsors?'],
  'Customer service': ['How would you handle an upset customer?', 'How do you set expectations during an outage?'],
  'Finance': ['How would you investigate a variance?', 'How would you verify an assumption in a forecast?'],
  'Healthcare': ['How do you prioritize competing demands in a handoff?', 'How would you raise a patient safety concern?'],
  'Retail': ['How would you respond to a stock discrepancy?', 'How do you handle a busy shift with fewer staff?'],
  'General': ['Tell me about a time you handled conflicting priorities.', 'Describe a setback, what you changed, and what you learned.'],
};
function Interview() {
  const [role, setRole] = useState('General');
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string,string>>({});
  const [mockStarted, setMockStarted] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  React.useEffect(() => {
    if (mockStarted === null) return;
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - mockStarted) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [mockStarted]);
  const [feedback, setFeedback] = useState('');
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [feedbackRun, setFeedbackRun] = useState<AbortController | null>(null);
  React.useEffect(() => () => feedbackRun?.abort(), [feedbackRun]);
  async function requestFeedback() {
    const controller = new AbortController();
    setFeedbackRun(controller);
    const timer = setTimeout(() => controller.abort(), 30_000);
    setFeedbackBusy(true);
    setFeedback('');
    try {
      const result = await getLocalFeedback(Object.entries(answers).map(([key,value]) => key + ': ' + value).join('\n'), controller.signal);
      if (controller.signal.aborted) setFeedback('Local feedback timed out.');
      else setFeedback(result.unavailable ? 'No ready browser model is available on this device. You can continue with the STAR builder.' : result.feedback || 'The model returned no feedback.');
    } catch { setFeedback('Local feedback could not finish. You can continue with the STAR builder.'); }
    finally { clearTimeout(timer); setFeedbackBusy(false); setFeedbackRun(null); }
  }
  const questions = role === 'General' ? roles.General : [...roles[role], ...roles.General];
  return <><PageHead title="Interview Preparation" description="Work through role-specific practice questions and write a structured answer."/>
    <div className="columns"><section className="panel">
      <label>Role<select disabled={feedbackBusy} value={role} onChange={event => { setRole(event.target.value); setIndex(0); setAnswers({}); setFeedback(''); }}>{Object.keys(roles).map(role => <option key={role}>{role}</option>)}</select></label>
      <h2>Practice question {index + 1} of {questions.length}</h2><p>{questions[index]}</p>
      <div className="actions"><button onClick={() => {
        if (mockStarted === null) { setElapsed(0); setMockStarted(Date.now()); }
        else setMockStarted(null);
      }}>{mockStarted === null ? 'Start timed practice' : 'End timed practice'}</button><output aria-label="Elapsed practice time">{Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2,'0')}</output></div>
      <details><summary>Example answer structure</summary><p>Imagine two requests arrived with the same deadline. Start by explaining the deadline and your responsibility. Describe how you checked which task affected more people, agreed on an order with the owners, and shared a revised delivery time. End with the outcome you personally observed.</p></details>
      <button disabled={feedbackBusy} onClick={() => { setIndex((index + 1) % questions.length); setAnswers({}); setFeedback(''); }}>Next question</button>
      <h3>Interview checklist</h3>
      {['Read the posting and research the team', 'Choose examples from your own experience', 'Prepare two questions for the interviewer', 'Confirm time, location, or meeting link'].map(item => <label className="check" key={item}><input type="checkbox"/>{item}</label>)}
    </section><section className="panel"><h2>STAR answer builder</h2>{['Situation','Task','Action','Result'].map(key => <label key={key}>{key}<textarea rows={3} maxLength={1500} disabled={feedbackBusy} value={answers[key] ?? ''} onChange={event => setAnswers({ ...answers, [key]: event.target.value })}/></label>)}
    <button onClick={() => download('interview-answer.txt', questions[index] + '\n\n' + Object.entries(answers).map(([key, value]) => key + '\n' + value).join('\n\n'), 'text/plain')}>Export practice answer</button>
    <details><summary>Optional on-device feedback</summary>
      <p>Uses a ready browser model when available. CareerKit does not request a model download. The browser manages its own model downloads and updates.</p>
      <button disabled={feedbackBusy || !Object.values(answers).some(value => value.trim())} onClick={() => void requestFeedback()}>{feedbackBusy ? 'Checking locally…' : 'Request on-device feedback'}</button>
      <p className="excerpt" role="status">{feedback}</p>
    </details></section></div></>;
}

function Salary() {
  const [mode, setMode] = useState('annual');
  const [amount, setAmount] = useState('');
  const [hours, setHours] = useState('40');
  const [weeks, setWeeks] = useState('52');
  const [gross, setGross] = useState('');
  const tax = gross ? estimateEnglandPay(Number(gross)) : null;
  const pounds = (value: number) => value.toLocaleString('en-GB', { style:'currency', currency:'GBP' });
  const [offers, setOffers] = useState([{pay:'', benefits:'', costs:''},{pay:'', benefits:'', costs:''}]);
  const annualHours = Number(hours) * Number(weeks);
  const conversionError = !hours || Number(hours) <= 0 || Number(hours) > 168 ? 'Enter hours per week greater than 0 and at most 168.'
    : !weeks || Number(weeks) <= 0 || Number(weeks) > 52 ? 'Enter paid weeks per year greater than 0 and at most 52.'
    : amount && Number(amount) < 0 ? 'Enter a pay amount of zero or more.' : '';
  const converted = mode === 'annual' ? Number(amount) / annualHours : Number(amount) * annualHours;
  const result = amount && !conversionError && Number.isFinite(converted) ? converted : null;
  return <><PageHead title="Salary Tools" description="Compare pre-tax rates and offers in the same currency."/>
    <section className="panel"><h2>Pay rate converter</h2><div className="fields"><label>Conversion<select value={mode} onChange={event => setMode(event.target.value)}><option value="annual">Annual to hourly</option><option value="hourly">Hourly to annual</option></select></label>
      {[['Pay amount', amount, setAmount], ['Hours per week', hours, setHours], ['Paid weeks per year', weeks, setWeeks]].map(([label, value, setter]: any) => <label key={label}>{label}<input type="number" min="0" step="any" value={value} onChange={event => setter(event.target.value)}/></label>)}
    </div>{conversionError && <p role="status">{conversionError}</p>}{result !== null && <p className="score">{result.toLocaleString(undefined,{ maximumFractionDigits: 2 })} {mode === 'annual' ? 'per hour' : 'per year'}</p>}
    <p>Gross pay assumes the hours and paid weeks you enter. Use fewer paid weeks to compare a contract with unpaid time off. </p></section>
    <section className="panel"><h2>England gross-to-net estimate</h2>
      <p>Tax year {taxYear}. Assumes an employee with standard personal allowance rules, category A National Insurance and no other taxable income. Annualised National Insurance can differ from payroll. Pension, salary sacrifice, student loans, benefits and other adjustments are outside this estimate.</p>
      <label>Gross annual pay in pounds<input type="number" min="0" max="10000000" step="any" value={gross} onChange={event => setGross(event.target.value)}/></label>
      {tax && <p>Estimated take-home <strong>{pounds(tax.net)}</strong> · Income tax {pounds(tax.incomeTax)} · National Insurance {pounds(tax.insurance)}</p>}
      <a href="https://www.gov.uk/guidance/rates-and-thresholds-for-employers-2026-to-2027" target="_blank" rel="noopener noreferrer">HMRC rates for {taxYear}</a>
    </section>
    <section className="panel"><h2>Compare job offers</h2><div className="columns">{offers.map((offer,index) => <div key={index}><h3>Offer {index + 1}</h3>
      {([['pay','Annual gross pay'], ['benefits','Annual value of benefits'], ['costs','Annual work expenses']] as const).map(([key,label]) => <label key={key}>{label}<input type="number" min="0" step="any" value={offer[key]} onChange={event => setOffers(offers.map((current,i) => i === index ? { ...current, [key]: event.target.value } : current))}/></label>)}
      {!!offer.pay && Object.values(offer).every(value => Number(value) >= 0) && <p>Estimated annual value {(Number(offer.pay)+Number(offer.benefits)-Number(offer.costs)).toLocaleString()}</p>}</div>)}</div></section></>;
}

function asSentence(text: string) {
  return /[.!?…]/.test(text.at(-1) ?? '') || text.endsWith('.]') ? text : text + '.';
}

const templates: Record<string, (name: string, role: string, company: string, fact: string) => string> = {
  'Cover letter': (name, role, company, fact) => 'Dear hiring team,\n\nI am applying for the ' + role + ' role at ' + company + '. ' + asSentence(fact) + '\n\nThank you for considering my application.\n\n' + name,
  'Recruiter message': (name, role, company, fact) => 'Hello, I’m ' + name + '. I’m interested in the ' + role + ' role at ' + company + '. ' + asSentence(fact) + ' Would you be open to a brief conversation?',
  'Networking message': (name, role, company, fact) => 'Hello, I’m ' + name + ' and I’m exploring ' + role + ' opportunities. ' + asSentence(fact) + ' I’d appreciate hearing about your experience at ' + company + '.',
  'Referral request': (name, role, company, fact) => 'Hello, I’m considering the ' + role + ' opening at ' + company + '. ' + asSentence(fact) + ' Would you feel comfortable referring me? I can share the posting and my resume. Thanks, ' + name,
  'Application follow-up': (name, role, company, fact) => 'Hello, I’m following up on my application for ' + role + ' at ' + company + '. ' + asSentence(fact) + ' Could you share any updates on next steps? Thank you, ' + name,
  'Interview thank-you': (name, role, company, fact) => 'Hello, thank you for speaking with me about ' + role + ' at ' + company + '. ' + asSentence(fact) + ' I appreciate your time and look forward to hearing about next steps. ' + name,
  'Salary negotiation': (name, role, company, fact) => 'Hello, thank you for the offer for ' + role + ' at ' + company + '. ' + asSentence(fact) + ' Could we discuss the compensation package and where there may be flexibility? Thanks, ' + name,
  'Professional summary': (_, role, __, fact) => role + '\n' + fact,
  'Achievement bullet': (_, __, ___, fact) => '• ' + fact,
};
function Resources() {
  const [template, setTemplate] = useState('Cover letter');
  const [fields, setFields] = useState({ name:'', role:'', company:'', fact:'' });
  const [output, setOutput] = useState('');
  return <><PageHead title="Career Resources" description="Draft application messages with templates and facts you supply."/><section className="panel">
    <h2>Application writing tools</h2><label>Template<select value={template} onChange={event => setTemplate(event.target.value)}>{Object.keys(templates).map(item => <option key={item}>{item}</option>)}</select></label>
    <div className="fields">{([['name','Your name'], ['role','Role'], ['company','Company'], ['fact','Your relevant example or context']] as const).map(([key,label]) => <label key={key}>{label}<input maxLength={1400} value={fields[key]} onChange={event => setFields({ ...fields, [key]: event.target.value })}/></label>)}</div>
    <div className="actions"><button className="primary" onClick={() => setOutput(templates[template](fields.name || '[Your name]', fields.role || '[Role]', fields.company || '[Company]', fields.fact.trim() || '[Add your own context.]'))}>Generate draft</button><button disabled={!output} onClick={() => download('careerkit-draft.txt', output, 'text/plain')}>Export draft</button></div>
    <label>Draft<textarea rows={9} value={output} onChange={event => setOutput(event.target.value)}/></label>
  </section><section className="panel"><h2>Prepare before applying</h2><ol><li>Check the source posting for its location, eligibility, and closing date.</li><li>Choose resume examples that directly address the employer’s requirements.</li><li>Review the generated draft and replace placeholders with your own details.</li></ol></section></>;
}
function PageHead({ title, description }: { title:string, description:string }) {
  return <div className="page-head"><h1>{title}</h1><p>{description}</p></div>;
}

const profileFields = {
  givenName:'First name', familyName:'Last name', name:'Full name', email:'Email', tel:'Phone', city:'City', country:'Country',
  summary:'Professional summary', skills:'Skills inventory', certifications:'Certifications and expiry dates', goals:'Career planning checklist',
} as const;
const contactFields = ['givenName','familyName','name','email','tel','city','country'] as const;
type ProfileKey = keyof typeof profileFields;

function CareerProfile() {
  const [profile, setProfile] = useState<Partial<Record<ProfileKey,string>>>(() => readLocal('profile', {}));
  const [message, setMessage] = useState('');
  function clean(record: any) {
    if (!record || typeof record !== 'object' || Array.isArray(record)) throw new Error();
    const fields: Partial<Record<ProfileKey,string>> = {};
    for (const key of Object.keys(profileFields) as ProfileKey[]) {
      if (record[key] === undefined) continue;
      const cap = (contactFields as readonly string[]).includes(key) ? 240 : 3000;
      if (typeof record[key] !== 'string' || record[key].length > cap) throw new Error();
      fields[key] = record[key].trim();
    }
    return fields;
  }
  return <><PageHead title="Career Profile" description="Keep your contact details, skills, certifications and career goals in this browser."/>
    <section className="panel"><form onSubmit={event => {
      event.preventDefault();
      if (saveLocal('profile', clean(profile))) setMessage('Profile saved on this device.');
      else setMessage('Browser storage is unavailable or full.');
    }}>
      <div className="fields">{contactFields.map(key => <label key={key}>{profileFields[key]}<input maxLength={240} type={key === 'email' ? 'email' : key === 'tel' ? 'tel' : 'text'} value={profile[key] ?? ''} onChange={event => setProfile({ ...profile, [key]: event.target.value })}/></label>)}</div>
      {(['summary','skills','certifications','goals'] as const).map(key => <label key={key}>{profileFields[key]}<textarea maxLength={3000} rows={3} value={profile[key] ?? ''} onChange={event => setProfile({ ...profile, [key]: event.target.value })}/></label>)}
      <button className="primary">Save on this device</button>
    </form><div className="actions">
      <button onClick={() => download('careerkit-profile.json', JSON.stringify({ version:1, profile:clean(profile) }, null, 2), 'application/json')}>Backup profile</button>
      <button onClick={() => download('careerkit-contact-profile.json', JSON.stringify({ version:1, profile:Object.fromEntries(contactFields.map(key => [key, (profile[key] ?? '').trim()])) }, null, 2), 'application/json')}>Export contact fields for extension</button>
      <label>Restore profile<input type="file" accept=".json" onChange={async event => {
        const file = event.target.files?.[0]; event.target.value = ''; if (!file) return;
        try {
          if (file.size > 60_000) throw new Error();
          const input = JSON.parse(await file.text()); if (input.version !== 1) throw new Error();
          const next = clean(input.profile);
          if (confirm('Replace the website profile with this backup?') && saveLocal('profile', next)) { setProfile(next); setMessage('Profile restored.'); }
        } catch { setMessage('Profile backup is invalid or too large.'); }
      }}/></label>
      <button onClick={() => { if (confirm('Clear the website profile?') && saveLocal('profile', {})) { setProfile({}); setMessage('Profile cleared.'); } }}>Delete profile</button>
    </div><p role="status">{message}</p></section></>;
}

const info: Record<string, [string, string, string]> = {
  '/autofill-extension': ['Autofill Extension', 'Prepare a resume and cover letter, then fill selected fields on compatible desktop Chrome forms.', 'This unpacked extension has been tested on controlled forms. Employer portals vary. Only use it where permitted. A website can read or upload shared values immediately, even before you submit.'],
  '/autopilot': ['Autopilot', 'Manage a local review queue in the unpacked extension.', 'Queue entries can open an authorized application form for review. Submit directly on the employer page. Confirmation is recorded only when you mark it in the extension after checking the outcome. Your browser and device must be available.'],
  '/about': ['About CareerKit', 'Your Career. Zero Cost.', 'CareerKit combines supported public job sources with browser-based career tools. The platform has no registration requirement.'],
  '/privacy': ['Privacy Policy', 'Your personal career data stays on your device until you choose to share it with an employer.', 'Public static asset requests disclose connection information such as IP address and browser headers to the host. Resumes, drafts, and search text stay in browser memory unless you choose to save or export. The tracker, saved jobs, and resume versions use browser storage. Anyone with access to your browser profile or exported files may be able to read them. When you fill or submit an employer form, that website can receive the authorized field values and applies its own policy.'],
  '/faq': ['FAQ', 'Which jobs are included?', 'Worldwide covers the current remote job feeds from We Work Remotely, Jobicy, Remote OK and Remotive. CareerKit aims to check for new jobs every two hours. Jobicy delays listings by three hours and Remotive by 24 hours. Time filters use source posting times. A source may delay, limit or remove results. Country pages include jobs classified for that country. Sponsorship labels reflect available wording about the particular role. Confirm employer requirements directly.'],
  '/contact': ['Contact', 'A CareerKit contact address is pending.', 'The project repository is the current channel for reporting software issues. Keep personal career information out of issue reports.'],
  '/sponsor-us': ['Sponsor Us', 'CareerKit serves job seekers using free search and preparation tools.', 'Proposed placements include the homepage, job search, and public career resources. Sponsorship is inactive pending owner approval and business contact details. Sponsored placements are labeled and have no influence on organic results or resume scores.'],
};

export default function Tools({ path }: { path: string }) {
  const infoPage = info[path];
  return <div className="wrap tool-page">{['/resume-tools', '/resume-builder', '/resume-match', '/ats-checker'].includes(path) ? <Resume/>
    : path === '/career-profile' ? <CareerProfile/> : path === '/application-tracker' ? <Tracker/> : path === '/interview-preparation' ? <Interview/> : path === '/salary-tools' ? <Salary/> : path === '/career-resources' ? <Resources/>
    : infoPage ? <><PageHead title={infoPage[0]} description={infoPage[1]}/><section className="panel"><p>{infoPage[2]}</p>
      {path === '/about' && <p>Use the same site to compare a resume with a listing, prepare for an interview, or track applications in this browser. Job listings link back to the original source so you can confirm the details before applying.</p>}
      {path === '/faq' && <>
        <h2>Where are my resumes and application records saved?</h2><p>Saved versions and tracker records are stored in this browser. Use the export tools to keep a backup before clearing browser data or moving to another device.</p>
        <h2>Can I use the extension on mobile?</h2><p>The unpacked extension is intended for supported desktop Chromium browsers. Job search, resume tools, and the tracker work independently on the website.</p>
        <h2>How do I check whether a job is still open?</h2><p>Check the feed refresh time and open the original listing. Employers may close or update a role between refreshes.</p>
      </>}
      {path === '/privacy' && <button onClick={() => { if (confirm('Delete all CareerKit website data from this browser?')) { clearCareerKit(); location.reload(); } }}>Clear local website data</button>}
      {path === '/contact' && <a href="https://github.com/madhukambampati/job-agent/issues" target="_blank" rel="noopener noreferrer">Project issues <ArrowUpRight size={15}/></a>}
      {path === '/autofill-extension' && <>
        <a className="primary" href="/careerkit-extension.zip" download>Download extension ZIP</a>
        <h2>Install on desktop</h2>
        <ol><li>Extract the ZIP on your computer. Open <code>chrome://extensions</code> and enable Developer mode.</li>
        <li>Choose <strong>Load unpacked</strong> and select the folder containing manifest.json.</li>
        <li>Open CareerKit settings, enter your contact details and approve the exact employer origin where autofill is permitted.</li></ol>
        <h2>Apply with your documents</h2>
        <ol><li>On a CareerKit job, choose Apply, provide a resume and review both drafts. On the paired site, choose Share with extension and then Import from CareerKit in the popup. Confirm the listing. Alternatively, Export for extension saves a private JSON file.</li>
        <li>Open the employer form. If you exported a file, import it now. You can also start on a permitted employer page by highlighting public job text and choosing Use selected job description in the popup.</li>
        <li>Scan the tab and check the destination, role and field values. Choose which fields and files to share, then fill them.</li>
        <li>Handle unsupported uploads, authentication and screening questions yourself. Check the final form and submit it on the employer site.</li></ol>
        <p>Clear the application from the popup and remove downloaded private files when done. Website data and extension data are separate.</p>
      </>}
      {path === '/autopilot' && <><ol><li>Filter jobs and export a review queue from Find Jobs.</li><li>Review source listings or enter an authorized employer form URL.</li><li>Import jobs into the extension, then open one for review.</li><li>Submit on the employer site and record its actual outcome.</li></ol><a href="/jobs">Find jobs <ArrowUpRight size={15}/></a></>}
    </section></> : <><PageHead title="Page unavailable" description="Explore available jobs and career tools."/><a href="/">Return home</a></>}</div>;
}
