import { useIsMobile } from "@/hooks/use-mobile";
import { useMemo, useState, type CSSProperties } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Link } from "@tanstack/react-router";
import { scoreJob, useJobs, type Job } from "@/lib/match";
import { ALL_STATUSES, inDays, removeApplication, setState, updateApplication, useSaveStatus, useStore, type AppStatus, type Application } from "@/lib/store";
import { ApplicationDetail } from "@/components/application-detail";

interface Column { key: string; label: string; statuses: AppStatus[]; dropTo: AppStatus; hint: string }

const COLUMNS: Column[] = [
  { key: "saved", label: "Saved", statuses: ["Saved", "Preparing"], dropTo: "Saved", hint: "Shortlisted or being tailored" },
  { key: "applied", label: "Applied", statuses: ["Applied"], dropTo: "Applied", hint: "Waiting to hear back" },
  { key: "interviewing", label: "Interviewing", statuses: ["Interviewing"], dropTo: "Interviewing", hint: "In conversations" },
  { key: "offer", label: "Offer", statuses: ["Offer"], dropTo: "Offer", hint: "Decide and negotiate" },
  { key: "archived", label: "Archived", statuses: ["Rejected", "Archived"], dropTo: "Archived", hint: "Closed or withdrawn" },
];

const today = () => inDays(0);

function dueLabel(a: Application) {
  if (a.followUpDone || ["Rejected", "Archived", "Saved", "Preparing"].includes(a.status)) return null;
  const t = today();
  if (a.followUp < t) return { text: "Follow-up overdue", tone: "bg-destructive/15 text-destructive" };
  if (a.followUp === t) return { text: "Follow up today", tone: "bg-warning/20 text-foreground" };
  return null;
}

function Empty() {
  const navigate = useNavigate({ from: "/" });
  return (
    <div className="dot-grid rounded-2xl border border-dashed p-12 text-center">
      <p className="text-xl font-semibold">Nothing tracked yet</p>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">Save roles from Find Jobs, or tailor an application, and they'll land on this board with status, documents and follow-up dates.</p>
      <button onClick={() => navigate({ search: { view: "find" }, hash: "workspace" })} className="mt-5 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-all duration-300 hover:scale-105">
        Go to Find Jobs
      </button>
    </div>
  );
}

function FollowUpAlerts({ items, onOpen }: { items: { app: Application; job: Job }[]; onOpen: (id: string) => void }) {
  const t = today();
  const soon = inDays(3);
  const due = items
    .filter(({ app: a }) => !a.followUpDone && !["Rejected", "Archived", "Saved", "Preparing"].includes(a.status) && a.followUp <= soon)
    .sort((x, y) => x.app.followUp.localeCompare(y.app.followUp));
  if (!due.length) return null;
  const label = (d: string) => (d < t ? "Overdue" : d === t ? "Today" : new Date(d + "T00:00").toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }));
  return (
    <section aria-label="Follow-up reminders" className="rounded-2xl border border-warning/50 bg-warning/10 p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">Follow-ups in the next 3 days</h3>
        <span className="font-mono text-xs text-muted-foreground">{due.length}</span>
      </div>
      <ul className="mt-3 divide-y divide-border rounded-xl border bg-card">
        {due.map(({ app, job }) => (
          <li key={app.id} className="flex flex-wrap items-center gap-3 px-3.5 py-2.5">
            <span className={`w-20 shrink-0 rounded-md px-2 py-0.5 text-center text-[11px] font-semibold ${app.followUp < t ? "bg-destructive/15 text-destructive" : app.followUp === t ? "bg-warning/25 text-foreground" : "bg-muted text-muted-foreground"}`}>{label(app.followUp)}</span>
            <button onClick={() => onOpen(app.id)} className="min-w-0 flex-1 truncate text-left text-sm font-medium hover:text-primary">{job.title} <span className="text-muted-foreground">· {job.company}</span></button>
            <div className="flex gap-1.5">
              <button onClick={() => updateApplication(app.id, { followUp: inDays(7), followUpDone: false })} className="rounded-md border px-2.5 py-1 text-xs font-medium hover:bg-muted">Snooze 1 wk</button>
              <button onClick={() => updateApplication(app.id, { followUpDone: true })} className="rounded-md bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground hover:bg-primary/90">Followed up</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function SaveBadge() {
  const s = useSaveStatus();
  if (s.kind === "error") return <span role="alert" className="text-xs font-medium text-destructive">{s.message}</span>;
  if (s.kind === "guest")
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
        {import.meta.env.VITE_CONVEX_URL
          ? <>Not saved yet · <Link to="/signin" className="font-medium text-primary">Sign in to keep your work</Link></>
          : <>Saved in this browser</>}
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <span className={`size-1.5 rounded-full ${s.kind === "saved" ? "bg-success" : "animate-pulse bg-info"}`} />
      {s.kind === "loading" ? "Loading your workspace…" : s.kind === "saving" ? "Saving to Shipper Cloud…" : `Synced to your account · ${new Date(s.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`}
    </span>
  );
}

interface TrackerItem {
  app: Application;
  job: Job;
  fit: number | null;
}

function OpenReview({ job }: { job: Job }) {
  const navigate = useNavigate({ from: "/" });
  return <button className="rounded px-2 py-2 text-xs font-semibold text-primary hover:bg-muted" onClick={() => {
    setState({ selectedJobId: job.id });
    void navigate({ search: { view: "review" }, hash: "workspace" });
  }}>Open review</button>;
}

function BoardCard({ app, job, fit, onOpen }: TrackerItem & { onOpen: () => void }) {
  const due = dueLabel(app);
  const colIndex = COLUMNS.findIndex((c) => c.statuses.includes(app.status));
  const move = (dir: -1 | 1) => {
    const target = COLUMNS[colIndex + dir];
    if (target) updateApplication(app.id, { status: target.dropTo });
  };
  return (
    <div
      draggable
      onDragStart={(e) => { e.dataTransfer.setData("text/plain", app.id); e.dataTransfer.effectAllowed = "move"; }}
      className="group cursor-grab rounded-xl border bg-card p-3.5 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md active:cursor-grabbing"
    >
      <button onClick={onOpen} className="block w-full text-left">
        <p className="text-sm font-semibold leading-snug">{job.title}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{job.company} · {job.primarySource}</p>
      </button>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium">{app.status}</span>
        {fit !== null && <span className="rounded-md bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground">{fit} fit</span>}
        {app.documents.length > 0 && <span className="rounded-md bg-accent px-2 py-0.5 text-[11px] font-medium text-accent-foreground">{app.documents.length} doc{app.documents.length > 1 ? "s" : ""}</span>}
        {app.submissions.length > 1 && <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium">v{app.submissions.length}</span>}
        {app.history.some((h) => h.kind === "note") && <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium">{app.history.filter((h) => h.kind === "note").length} note{app.history.filter((h) => h.kind === "note").length > 1 ? "s" : ""}</span>}
        {due && <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${due.tone}`}>{due.text}</span>}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-1 border-t pt-2">
        <span className={`text-xs ${due?.text.includes("overdue") ? "text-destructive" : "text-muted-foreground"}`}>{["Saved", "Preparing"].includes(app.status) ? "Not submitted" : `Follow up ${app.followUp}`}</span>
        <OpenReview job={job} />
        <div className="flex gap-1">
          <button aria-label="Move left" disabled={colIndex <= 0} onClick={() => move(-1)} className="grid size-11 place-items-center rounded-md border text-sm hover:bg-muted disabled:opacity-30 lg:size-8">←</button>
          <button aria-label="Move right" disabled={colIndex >= COLUMNS.length - 1} onClick={() => move(1)} className="grid size-11 place-items-center rounded-md border text-sm hover:bg-muted disabled:opacity-30 lg:size-8">→</button>
        </div>
      </div>
    </div>
  );
}

function Board({ items, onOpen }: { items: TrackerItem[]; onOpen: (id: string) => void }) {
  const [over, setOver] = useState<string | null>(null);
  return (
    <div className="grid items-start gap-2 sm:grid-cols-2 lg:[grid-template-columns:var(--board-columns)]" style={{
      "--board-columns": COLUMNS.map((col) => items.some(({ app }) => col.statuses.includes(app.status)) ? "minmax(0,1.6fr)" : "minmax(0,1fr)").join(" "),
    } as CSSProperties}>
      {COLUMNS.map((col) => {
        const list = items.filter((i) => col.statuses.includes(i.app.status));
        return (
          <section
            key={col.key}
            onDragOver={(e) => { e.preventDefault(); setOver(col.key); }}
            onDragLeave={() => setOver((o) => (o === col.key ? null : o))}
            onDrop={(e) => {
              e.preventDefault();
              setOver(null);
              const id = e.dataTransfer.getData("text/plain");
              const app = items.find((i) => i.app.id === id)?.app;
              if (app && !col.statuses.includes(app.status)) updateApplication(id, { status: col.dropTo });
            }}
            className={`flex min-w-0 flex-col rounded-xl border bg-muted/40 p-3 transition-all duration-300 ${over === col.key ? "border-primary bg-accent/60" : ""}`}
          >
            <header className="mb-2 flex items-baseline justify-between px-1">
              <div>
                <h3 className="text-sm font-semibold">{col.label}</h3>
                <p className="text-[11px] text-muted-foreground">{col.hint}</p>
              </div>
              <span className="font-mono text-sm font-semibold text-muted-foreground">{list.length}</span>
            </header>
            <div className="flex flex-1 flex-col gap-2.5">
              {list.map(({ app, job, fit }) => <BoardCard key={app.id} app={app} job={job} fit={fit} onOpen={() => onOpen(app.id)} />)}
              {!list.length && <p className="grid flex-1 place-items-center rounded-xl border border-dashed px-2 py-2 text-center text-xs text-muted-foreground">Drag a role here</p>}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function ListTable({ items, onOpen }: { items: TrackerItem[]; onOpen: (id: string) => void }) {
  return (
    <div className="overflow-x-auto rounded-2xl border bg-card">
      <table className="block w-full text-sm md:table md:min-w-[730px]">
        <thead className="hidden border-b md:table-header-group text-left text-xs uppercase tracking-wider text-muted-foreground">
          <tr><th className="p-4">Role</th><th className="p-4">Status</th><th className="p-4">Follow up</th><th className="p-4">Documents</th><th className="p-4" /></tr>
        </thead>
        <tbody className="block md:table-row-group">
          {items.map(({ app: a, job, fit }) => {
            const due = dueLabel(a);
            return (
              <tr key={a.id} className="block border-b py-2 last:border-0 md:table-row">
                <td className="block px-3 py-1.5 md:table-cell md:p-4">
                  <button onClick={() => onOpen(a.id)} className="text-left font-semibold hover:text-primary">{job.title}</button>
                  {fit !== null && <span className="ml-2 text-xs text-muted-foreground">{fit} fit</span>}
                  {job.live
                    ? <a href={job.primaryUrl} target="_blank" rel="noreferrer" className="block text-xs text-muted-foreground hover:text-primary">{job.company} · {job.primarySource} ↗</a>
                    : <span className="block text-xs text-muted-foreground">{job.company} · Sample listing</span>}
                </td>
                <td className="block px-3 py-1.5 md:table-cell md:p-4">
                  <select aria-label={`Status for ${job.title}`} value={a.status} onChange={(e) => updateApplication(a.id, { status: e.target.value as AppStatus })} className="rounded-lg border bg-background px-3.5 py-2 text-sm">
                    {ALL_STATUSES.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </td>
                <td className="block px-3 py-1.5 md:table-cell md:p-4">
                  <input aria-label={`Follow-up date for ${job.title}`} type="date" value={a.followUp} onChange={(e) => updateApplication(a.id, { followUp: e.target.value, followUpDone: false })} className="rounded-lg border bg-background px-3 py-2 text-sm" />
                  {due && <p className={`mt-1 inline-block rounded px-1.5 text-[11px] font-semibold ${due.tone}`}>{due.text}</p>}
                </td>
                <td className="block px-3 py-1.5 md:table-cell md:p-4 text-muted-foreground">{a.documents.length ? a.documents.join(", ") : "None yet"}</td>
                <td className="block px-3 py-1.5 md:table-cell md:p-4 text-right"><OpenReview job={job} /><button onClick={() => { if (window.confirm(`Remove ${job.title} and its tracker history?`)) removeApplication(a.id); }} className="rounded-lg px-3 py-2 text-xs font-medium text-destructive hover:bg-destructive/10">Remove</button></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function TrackerView() {
  const apps = useStore((s) => s.applications);
  const { jobs } = useJobs();
  const resume = useStore((s) => s.resume);
  const prefs = useStore((s) => s.prefs);
  const isMobile = useIsMobile();
  const [chosenMode, setMode] = useState<"board" | "list" | null>(null);
  const mode = chosenMode ?? (isMobile ? "list" : "board");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const items = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return apps
      .map((app) => ({ app, job: jobs.find((j) => j.id === app.jobId) }))
      .filter((i): i is { app: Application; job: Job } => !!i.job)
      .filter((i) => !needle || `${i.job.title} ${i.job.company} ${i.job.primarySource}`.toLowerCase().includes(needle))
      .map((item) => ({ ...item, fit: scoreJob(item.job, resume, prefs)?.score ?? null }));
  }, [apps, jobs, prefs, q, resume]);

  if (!apps.length) return <Empty />;

  const active = apps.filter((a) => !["Rejected", "Archived"].includes(a.status)).length;
  const applied = apps.filter((a) => a.submittedAt || ["Applied", "Interviewing", "Offer"].includes(a.status)).length;
  const overdue = apps.filter((a) => dueLabel(a)?.text === "Follow-up overdue").length;
  const interviews = apps.filter((a) => ["Interviewing", "Offer"].includes(a.status)).length;
  const open = items.find((i) => i.app.id === openId);

  return (
    <div className="space-y-4">
      <FollowUpAlerts items={items} onOpen={setOpenId} />
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {[
          { n: active, l: "Active roles" },
          { n: applied, l: "Applications" },
          { n: interviews, l: "Interviews & offers" },
          { n: overdue, l: "Follow-ups overdue", warn: overdue > 0 },
        ].map((s) => (
          <div key={s.l} className={`rounded-xl border bg-card p-3.5 ${s.warn ? "border-destructive/50" : ""}`}>
            <p className={`font-mono text-2xl font-semibold ${s.warn ? "text-destructive" : ""}`}>{s.n}</p>
            <p className="text-xs text-muted-foreground">{s.l}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div role="group" aria-label="Tracker view" className="inline-flex rounded-lg border bg-card p-1">
            {(["board", "list"] as const).map((m) => (
              <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)} className={`rounded-md px-3.5 py-1.5 text-sm font-medium capitalize transition-all duration-300 ${mode === m ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>{m}</button>
            ))}
          </div>
          <SaveBadge />
        </div>
        <input aria-label="Filter tracked roles" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by role, company or portal" className="w-full rounded-lg border bg-background px-3.5 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring sm:w-72" />
      </div>

      {!items.length ? (
        <div className="rounded-2xl border border-dashed p-10 text-center">
          <p className="font-semibold">No tracked roles match "{q}"</p>
          <button onClick={() => setQ("")} className="mt-3 rounded-lg border px-4 py-2 text-sm font-medium hover:bg-muted">Clear filter</button>
        </div>
      ) : mode === "board" ? (
        <Board items={items} onOpen={setOpenId} />
      ) : (
        <ListTable items={items} onOpen={setOpenId} />
      )}

      {open && <ApplicationDetail app={open.app} job={open.job} onClose={() => setOpenId(null)} />}
    </div>
  );
}
