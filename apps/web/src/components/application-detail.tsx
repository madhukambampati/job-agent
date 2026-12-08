import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import type { Job } from "@/lib/match";
import { ALL_STATUSES, addNote, inDays, removeApplication, setState, updateApplication, type AppStatus, type Application, type Submission } from "@/lib/store";

const kindTone: Record<string, string> = {
  status: "bg-info",
  submitted: "bg-success",
  followup: "bg-warning",
  note: "bg-primary",
};

function fmt(iso: string) {
  return new Date(iso).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name.endsWith(".txt") ? name : `${name}.txt`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function SubmissionItem({ s, open, onToggle }: { s: Submission; open: boolean; onToggle: () => void }) {
  const [tab, setTab] = useState(0);
  const tabs = [...s.documents.map((d) => ({ name: d.name, text: d.text })), ...(s.answers ? [{ name: "Form answers", text: s.answers }] : [])];
  const cur = tabs[Math.min(tab, tabs.length - 1)];
  return (
    <li className="rounded-xl border bg-card">
      <button onClick={onToggle} aria-expanded={open} className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-start">
        <span className="text-sm font-semibold">v{s.version} <span className="font-normal text-muted-foreground">· {s.channel === "autofill" ? "Auto-fill" : "External page"}</span></span>
        <span className="font-mono text-[11px] text-muted-foreground">{fmt(s.at)} {open ? "▴" : "▾"}</span>
      </button>
      {open && (
        <div className="border-t p-3">
          {!tabs.length ? (
            <p className="text-xs text-muted-foreground">This version was recorded before document snapshots were kept.</p>
          ) : (
            <>
              <div className="flex flex-wrap gap-1">
                {tabs.map((t, i) => (
                  <button key={t.name} onClick={() => setTab(i)} className={`rounded-md px-2.5 py-1 text-xs font-medium ${cur === t ? "bg-primary text-primary-foreground" : "border hover:bg-muted"}`}>{t.name.replace(/\.txt$/, "")}</button>
                ))}
              </div>
              <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap rounded-lg bg-muted p-3 font-mono text-[11px] leading-relaxed">{cur.text || "(empty)"}</pre>
              <button onClick={() => downloadText(cur.name, cur.text)} className="mt-2 rounded-md border px-2.5 py-1 text-xs font-medium hover:bg-muted">Download this file</button>
            </>
          )}
        </div>
      )}
    </li>
  );
}

export function ApplicationDetail({ app, job, onClose }: { app: Application; job: Job; onClose: () => void }) {
  const navigate = useNavigate({ from: "/careers" });
  const [note, setNote] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [openSub, setOpenSub] = useState<string | null>(null);

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const submittedish = !["Saved", "Preparing"].includes(app.status);
  const today = new Date().toISOString().slice(0, 10);
  const overdue = submittedish && !app.followUpDone && app.followUp < today;

  function snooze(days: number) {
    updateApplication(app.id, { followUp: inDays(days), followUpDone: false });
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50" onClick={onClose}>
      <aside role="dialog" aria-modal="true" aria-label={`${job.title} details`} onClick={(e) => e.stopPropagation()} className="flex h-full w-full max-w-md flex-col overflow-y-auto border-s bg-background shadow-2xl">
        <header className="sticky top-0 z-10 border-b bg-background p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-xs uppercase tracking-widest text-primary">{job.primarySource}</p>
              <h3 className="mt-1 text-lg font-semibold leading-snug">{job.title}</h3>
              <p className="text-sm text-muted-foreground">{job.company} · {job.location}</p>
            </div>
            <button onClick={onClose} aria-label="Close" className="rounded-lg px-2.5 py-1.5 text-lg leading-none hover:bg-muted">×</button>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <select aria-label="Application status" value={app.status} onChange={(e) => updateApplication(app.id, { status: e.target.value as AppStatus })} className="rounded-lg border bg-background px-3.5 py-2 text-sm font-medium">
              {ALL_STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
            <button onClick={() => { setState({ selectedJobId: job.id }); navigate({ search: { view: "review" }, hash: "workspace" }); }} className="rounded-lg border px-3.5 py-2 text-sm font-medium hover:bg-muted">Open in Review</button>
            {job.live && <a href={job.primaryUrl} target="_blank" rel="noreferrer" className="rounded-lg border px-3.5 py-2 text-sm font-medium hover:bg-muted">Posting ↗</a>}
          </div>
        </header>

        <div className="space-y-6 p-5">
          <section className={`rounded-xl border p-4 ${overdue ? "border-destructive/50 bg-destructive/5" : "bg-card"}`}>
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold">Follow-up</h4>
              {app.followUpDone ? <span className="rounded-md bg-success/15 px-2 py-0.5 text-xs font-medium text-success">Done</span> : overdue ? <span className="rounded-md bg-destructive/15 px-2 py-0.5 text-xs font-semibold text-destructive">Overdue</span> : null}
            </div>
            <input aria-label="Follow-up date" type="date" value={app.followUp} onChange={(e) => e.target.value && updateApplication(app.id, { followUp: e.target.value, followUpDone: false })} className="mt-3 w-full rounded-lg border bg-background px-3.5 py-2 text-sm" />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[["+3 days", 3], ["+1 week", 7], ["+2 weeks", 14]].map(([l, d]) => (
                <button key={l} onClick={() => snooze(d as number)} className="rounded-md border px-2.5 py-1 text-xs font-medium hover:bg-muted">{l}</button>
              ))}
              {!app.followUpDone && (
                <button onClick={() => updateApplication(app.id, { followUpDone: true })} className="ms-auto rounded-md bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground hover:bg-primary/90">Mark followed up</button>
              )}
            </div>
            {!submittedish && <p className="mt-2 text-xs text-muted-foreground">Reminders show on the board once the role is Applied or later.</p>}
          </section>

          <section>
            <h4 className="text-sm font-semibold">Submitted documents</h4>
            {app.documents.length ? (
              <ul className="mt-2 space-y-1.5">
                {app.documents.map((d) => <li key={d} className="rounded-lg bg-muted px-3 py-2 font-mono text-xs">{d}</li>)}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-muted-foreground">Nothing submitted yet. Tailor and approve this application in Review to record documents.</p>
            )}
            {app.submittedAt && <p className="mt-2 text-xs text-muted-foreground">Submitted {fmt(app.submittedAt)}</p>}
          </section>

          <section>
            <div className="flex items-baseline justify-between">
              <h4 className="text-sm font-semibold">Submitted versions</h4>
              <span className="font-mono text-xs text-muted-foreground">{app.submissions.length}</span>
            </div>
            {app.submissions.length ? (
              <ul className="mt-2 space-y-2">
                {app.submissions.map((s) => <SubmissionItem key={s.id} s={s} open={openSub === s.id} onToggle={() => setOpenSub(openSub === s.id ? null : s.id)} />)}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-muted-foreground">Each time you approve or send this application, the exact résumé, cover note and answers are saved here as a version.</p>
            )}
          </section>

          <section>
            <h4 className="text-sm font-semibold">Add a note</h4>
            <form onSubmit={(e) => { e.preventDefault(); addNote(app.id, note); setNote(""); }} className="mt-2 flex gap-2">
              <input aria-label="Application note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Recruiter call with Dana on Tue" className="flex-1 rounded-lg border bg-background px-3.5 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring" />
              <button disabled={!note.trim()} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">Add</button>
            </form>
          </section>

          <section>
            <h4 className="text-sm font-semibold">History</h4>
            {app.history.length ? (
              <ol className="mt-3 space-y-3 border-s ps-4">
                {app.history.map((h) => (
                  <li key={h.id} className="relative">
                    <span className={`absolute -left-[21px] top-1.5 size-2.5 rounded-full ring-4 ring-background ${kindTone[h.kind]}`} />
                    <p className="text-sm">{h.text}</p>
                    <p className="font-mono text-[11px] text-muted-foreground">{fmt(h.at)}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-2 text-xs text-muted-foreground">No activity recorded yet.</p>
            )}
          </section>

          <section className="border-t pt-5">
            {confirmRemove ? (
              <div className="flex items-center gap-2">
                <span className="flex-1 text-sm">Remove this role and its history?</span>
                <button onClick={() => setConfirmRemove(false)} className="rounded-lg border px-3 py-2 text-xs font-medium hover:bg-muted">Cancel</button>
                <button onClick={() => { removeApplication(app.id); onClose(); }} className="rounded-lg bg-destructive px-3 py-2 text-xs font-semibold text-white">Remove</button>
              </div>
            ) : (
              <button onClick={() => setConfirmRemove(true)} className="rounded-lg px-3 py-2 text-sm font-medium text-destructive hover:bg-destructive/10">Remove from tracker</button>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
