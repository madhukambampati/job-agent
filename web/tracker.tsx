import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ClipboardList, Pencil, Plus, Search, X } from 'lucide-react';
import { csvCell, download, readLocal, saveLocal } from './lib/local.mjs';
import { safeHttps } from './lib/jobs.mjs';
import { getCalendarMonth, localDateKey } from './lib/calendar.mjs';
import './tracker.css';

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

type Application = typeof blank & {id:string};
type Field = keyof typeof blank;
const essential:Field[] = ['title','company','status','date'];
const extra = trackerFields.filter(field => !essential.includes(field) && field !== 'notes');
const readApplications = ():Application[] => readLocal('tracker',[]).map(item => ({...blank,...item}));

export default function Tracker() {
  const [records,setRecords] = useState(readApplications);
  const [draft,setDraft] = useState({...blank,id:''});
  const dialog = useRef<HTMLDialogElement>(null);
  const [problem,setProblem] = useState('');
  const [message,setMessage] = useState('');
  const [query,setQuery] = useState('');
  const [view,setView] = useState('List');
  const [status,setStatus] = useState('');
  const [monthOffset,setMonthOffset] = useState(0);
  const [today,setToday] = useState(() => new Date());
  const month = getCalendarMonth(today.getFullYear(),today.getMonth()+monthOffset);
  const todayKey = localDateKey(today);

  useEffect(() => {
    const sync = (event:StorageEvent) => {
      if (event.key === 'careerkit:tracker' || !event.key) setRecords(readApplications());
    };
    const timer = setInterval(() => setToday(new Date()),60_000);
    window.addEventListener('storage',sync);
    return () => { clearInterval(timer); window.removeEventListener('storage',sync); };
  },[]);

  function replace(next:Application[]) {
    if (!saveLocal('tracker',next)) {
      const warn = dialog.current?.open ? setProblem : setMessage;
      warn('Local storage is unavailable or full.');
      return false;
    }
    setRecords(next);
    return true;
  }
  function resetFilters() { setQuery(''); setStatus(''); }
  function editor(item?:Application) {
    setDraft(item ?? {...blank,id:''});
    setProblem(''); setMessage('');
    const panel = dialog.current!;
    panel.querySelector('details')!.open = false;
    panel.showModal();
    panel.scrollTop = 0;
    panel.querySelector('input')?.focus();
  }
  function save(event:React.FormEvent) {
    event.preventDefault();
    const title = draft.title.trim(), company = draft.company.trim(), url = safeHttps(draft.url);
    if (!title || !company) return setProblem('Enter a job title and company.');
    if (![draft.date,draft.interview,draft.followup].every(validTrackerDate)) return setProblem(dateHelp);
    if (draft.url.trim() && !url) return setProblem('Enter an HTTPS application link or leave it blank.');
    if (draft.score && (!/^\d+(?:\.\d+)?$/.test(draft.score) || Number(draft.score)>100))
      return setProblem('Estimated match (%) must be blank or a number between 0 and 100.');
    if (records.some(item => item.id !== draft.id && (identity(item) === identity(draft) || (url && safeHttps(item.url) === url))))
      return setProblem('An application for this job already exists.');
    if (draft.id && !records.some(item => item.id === draft.id)) return setProblem('This application was removed in another tab.');
    const item = {...draft,title,company,url,id:draft.id || crypto.randomUUID()};
    if (replace(draft.id ? records.map(record => record.id === item.id ? item : record) : [item,...records])) {
      if (!draft.id) { resetFilters(); setView('List'); }
      dialog.current?.close(); setMessage('Application saved.');
    }
  }
  function field(name:Field) {
    const date = dateFields.includes(name);
    const update = (value:string) => setDraft({...draft,[name]:value});
    return <label key={name}>{labels[name]}
      {name === 'status' ? <select value={draft.status} onChange={e => update(e.target.value)}>{statuses.map(value => <option key={value}>{value}</option>)}</select>
      : name === 'notes' ? <textarea rows={3} maxLength={4000} value={draft.notes} onChange={e => update(e.target.value)}/>
      : <input type={date ? 'date' : name === 'url' ? 'url' : name === 'score' ? 'number' : 'text'}
        min={date ? firstTrackerDate : name === 'score' ? 0 : undefined}
        max={date ? lastTrackerDate : name === 'score' ? 100 : undefined}
        step={name === 'score' ? 'any' : undefined} required={name === 'title' || name === 'company'}
        onInvalid={e => { const details = e.currentTarget.closest('details'); if (details) details.open = true; }}
        value={draft[name]} maxLength={400} onChange={e => update(e.target.value)}/>}
    </label>;
  }
  const visible = records.filter(item => (!status || item.status === status) &&
    [item.title,item.company,item.country].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const calendar = visible.flatMap(item => [['Interview',item.interview],['Follow-up',item.followup]]
    .filter(([,date]) => date).map(([kind,date]) => ({kind,date,item}))).sort((a,b) => a.date.localeCompare(b.date));
  const due = calendar.filter(event => event.date === todayKey);
  const agenda = calendar.filter(event => month.days.some(day => day?.date === event.date));

  return <section className="wrap tracker">
    <div className="tr-head">
      <div><h1>Tracker</h1><p className="muted">{records.length} {records.length === 1 ? 'application' : 'applications'} · Saved in this browser</p></div>
      <button className="primary" onClick={() => editor()}><Plus size={17}/> Add application</button>
    </div>
    <div className="tr-filters">
      <label><Search size={18}/><input aria-label="Search records" type="search" placeholder="Search jobs or companies" value={query} onChange={e => setQuery(e.target.value)}/></label>
      <select aria-label="Filter status" value={status} onChange={e => setStatus(e.target.value)}><option value="">All statuses</option>{statuses.map(value => <option key={value}>{value}</option>)}</select>
      <div className="tr-views">{['List','Board','Calendar'].map(value => <button key={value} aria-pressed={view === value} onClick={() => setView(value)}>{value}</button>)}</div>
    </div>
    {!!due.length && <aside className="tr-due"><strong>Due today</strong>{due.map(({kind,item}) => <button key={kind+item.id} onClick={() => editor(item)}>{kind} · {item.title}</button>)}</aside>}
    {!visible.length && view !== 'Calendar' && <div className="tr-empty"><ClipboardList size={30}/>
      {records.length ? <><h2>No matching applications</h2><button onClick={resetFilters}>Clear filters</button></>
       : <><h2>No applications yet</h2><p>Add an application here or track a role from Jobs.</p></>}</div>}
    {!!visible.length && view === 'List' && <div className="tracker-table"><table aria-label="Applications">
      <thead><tr><th>Job title</th><th>Company</th><th>Status</th><th>Follow-up</th><th>Actions</th></tr></thead>
      <tbody>{visible.map(item => <tr key={item.id}>
        <td><strong>{item.title}</strong></td><td>{item.company}</td><td><span className="tr-badge">{item.status}</span></td>
        <td><span className="tr-mobile">Follow-up </span>{item.followup || '—'}</td>
        <td><button onClick={() => editor(item)}><Pencil size={14}/> Edit</button></td>
      </tr>)}</tbody></table></div>}
    {view === 'Board' && <div className="tr-board">{statuses.map(value => {
      const group = visible.filter(item => item.status === value);
      return group.length ? <section key={value}><h2>{value} · {group.length}</h2>{group.map(item =>
        <button key={item.id} onClick={() => editor(item)}>{item.title}<span>{item.company}</span></button>)}</section> : null;
    })}</div>}
    {view === 'Calendar' && <div className="tr-month">
      <div className="tr-nav"><button aria-label="Previous month" onClick={() => setMonthOffset(m => m-1)}><ChevronLeft size={16}/></button>
        <h2>{month.heading}</h2><button aria-label="Next month" onClick={() => setMonthOffset(m => m+1)}><ChevronRight size={16}/></button></div>
      <div className="calendar">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day => <strong key={day}>{day}</strong>)}
        {month.days.map((day,index) => <div key={index}>{day && <time dateTime={day.date} aria-current={day.date===todayKey ? 'date' : undefined}
          className={agenda.some(event => event.date === day.date) ? 'tr-scheduled' : ''}>{day.day}</time>}</div>)}
      </div>
      {agenda.map(({kind,date,item}) => <button className="tr-event" key={kind+item.id} onClick={() => editor(item)}>{date} · {kind} · {item.title} · {item.company}</button>)}
      {!agenda.length && <p>No interviews or follow-ups this month.</p>}
      <small>Reminders appear while the tracker is open.</small>
    </div>}
    <details className="tr-files"><summary>Backup and import</summary><div className="tr-actions">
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
            if (confirm('Replace all current application records with this backup?') && replace(next)) { resetFilters(); setView('List'); setMessage('Backup restored.'); }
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
        <button onClick={() => { if (confirm('Delete every saved application from this browser?') && replace([])) { setMessage('Applications cleared.'); resetFilters(); setView('List'); } }}>Clear records</button>
      </div><p className="muted">Exports contain private details. Keep them somewhere safe.</p>
    </details>
    <p role="status">{message}</p>
    <dialog ref={dialog} className="tr-editor" aria-labelledby="tr-title">
      <div className="tr-head"><h2 id="tr-title">{draft.id ? 'Edit application' : 'Add application'}</h2>
        <button aria-label="Close editor" onClick={() => dialog.current?.close()}><X size={18}/></button></div>
      <form onSubmit={save} autoComplete="off" spellCheck={false}>
        <div className="tr-fields">{essential.map(field)}</div>
        <details><summary>More details</summary><div className="tr-fields">{extra.map(field)}</div>{field('notes')}</details>
        {problem && <p role="alert">{problem}</p>}
        <div className="tr-actions">
          {draft.id && <button type="button" onClick={() => {
            if (confirm('Delete this application?') && replace(records.filter(item => item.id !== draft.id))) {
              dialog.current?.close(); setMessage('Application deleted.');
            }
          }}>Delete</button>}
          <button type="button" onClick={() => dialog.current?.close()}>Cancel</button>
          <button className="primary" type="submit">Save application</button>
        </div>
      </form>
    </dialog>
  </section>;
}
