import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { inferRole, testingRole } from "@/lib/resume-text";
import { countries, groupEvidence, matchesCountry, matchesQuery, scoreJob, useJobs, type Fit, type Job } from "@/lib/match";
import { LiveBoards } from "@/components/live-boards";
import { saveApplication, setState, useStore, type RemotePref } from "@/lib/store";

const SAMPLE_RESUME = `Maya Chen — Senior Product Designer, Brooklyn, NY
Summary: Product designer with 7 years in B2B SaaS and fintech, leading end-to-end work from user research to shipped UI.
Experience
Lead Product Designer, Brex (2022–present). Built and maintained a design systems library of 140 Figma components adopted by 9 product teams.
Ran 30+ user research interviews with finance admins and turned findings into a new approval flow that cut review time 38%.
Partnered with engineering on interactive prototyping in Figma and Framer for card controls and data visualization dashboards.
Product Designer, Squarespace (2019–2022). Owned interaction design for the commerce checkout, running A/B testing that raised conversion 6%.
Shipped mobile design for the Squarespace app and led accessibility audits against WCAG 2.1 AA.
Skills: Figma, prototyping, design systems, user research, interaction design, data visualization, accessibility, HTML/CSS front-end basics, mentoring two junior designers.`;

const EXAMPLES = ["Remote SDET jobs in Canada", "QA automation", "Product designer"];

function ScoreRing({ score }: { score: number }) {
  const c = 2 * Math.PI * 22;
  const tone = score >= 75 ? "text-success" : score >= 50 ? "text-warning" : "text-destructive";
  return (
    <div className={`relative grid size-16 shrink-0 place-items-center ${tone}`}>
      <svg viewBox="0 0 52 52" className="absolute inset-0 -rotate-90">
        <circle cx="26" cy="26" r="22" fill="none" stroke="currentColor" strokeOpacity="0.15" strokeWidth="5" />
        <circle cx="26" cy="26" r="22" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - (c * score) / 100} />
      </svg>
      <span className="font-mono text-base font-semibold text-foreground">{score}</span>
    </div>
  );
}

const inputCls = "w-full rounded-lg border bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring";

function ResumePanel() {
  const resume = useStore((s) => s.resume);
  const prefs = useStore((s) => s.prefs);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  function loadResume(fileName: string, pages: number, text: string) {
    const inferred = inferRole(text);
    setState((state) => ({
      resume: { fileName, pages, text },
      prefs: {
        ...state.prefs,
        role: !state.prefs.role || (state.resume && state.prefs.role === inferRole(state.resume.text))
          ? inferred
          : state.prefs.role,
      },
    }));
  }

  async function handle(file: File) {
    setBusy(true);
    setError(null);
    try {
      const { extractText } = await import("@/lib/extract-text");
      const { text, pages } = await extractText(file);
      loadResume(file.name, pages, text);
    } catch (e) {
      setError(e instanceof Error && e.name === "Error" ? e.message : "Could not read this résumé. Check that the file opens and try an unprotected PDF, DOCX, or TXT.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }
  const setPref = (p: Partial<typeof prefs>) => setState((s) => ({ prefs: { ...s.prefs, ...p } }));

  return (
    <div className="min-w-0 space-y-5">
      <div className="rounded-2xl border bg-card p-5">
        <h3 className="text-lg font-semibold">Your résumé</h3>
        <p className="mt-1 text-sm text-muted-foreground">PDF, DOCX, or TXT up to 5 MB. Read in your browser.</p>
        <label
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) handle(f); }}
          className={`dot-grid mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-7 text-center transition-all duration-300 ${drag ? "border-primary bg-accent" : "hover:border-primary/60"}`}
        >
          <input ref={fileRef} type="file" accept=".pdf,.docx,.txt" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) handle(f); }} />
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="text-primary"><path d="M12 16V4m0 0l-4 4m4-4l4 4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <span className="mt-2 text-sm font-semibold">{busy ? "Reading your résumé…" : resume ? "Replace résumé" : "Drop or choose a file"}</span>
        </label>
        <button onClick={() => { setError(null); loadResume("maya-chen-resume.txt", 0, SAMPLE_RESUME); }} className="mt-3 w-full rounded-lg border px-4 py-2 text-sm font-medium transition-all duration-300 hover:bg-muted">
          Try a sample résumé
        </button>
        {error && <p role="alert" className="mt-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        {resume && (
          <div className="mt-4 rounded-lg bg-muted p-3">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="truncate font-medium" title={resume.fileName}>{resume.fileName}</span>
              {resume.pages > 0 && <span className="shrink-0 font-mono text-xs text-muted-foreground">{resume.pages} {resume.pages === 1 ? "page" : "pages"}</span>}
            </div>
            <p className="mt-2 line-clamp-4 text-xs leading-relaxed text-muted-foreground">{resume.text.slice(0, 320)}</p>
          </div>
        )}
      </div>

      <div className="space-y-4 rounded-2xl border bg-card p-5">
        <h3 className="text-lg font-semibold">Preferences</h3>
        <label className="block text-sm font-medium">Target role
          <input aria-describedby="role-preference-hint" className={`${inputCls} mt-1.5`} placeholder="Optional" value={prefs.role} onChange={(e) => setPref({ role: e.target.value })} />
        </label>
        <p id="role-preference-hint" className="-mt-3 text-xs text-muted-foreground">Matching titles appear first.</p>
        <label className="block text-sm font-medium">Job country
          <select className={`${inputCls} mt-1.5`} value={prefs.country ?? ""} onChange={(e) => setPref({ country: e.target.value })}>
            <option value="">Any country</option>
            {countries.map(({ label, value }) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium">Your city or region
          <input className={`${inputCls} mt-1.5`} value={prefs.location} onChange={(e) => setPref({ location: e.target.value })} placeholder="Optional" />
        </label>
        <label className="block text-sm font-medium">Workplace
          <select className={`${inputCls} mt-1.5`} value={prefs.remote} onChange={(e) => setPref({ remote: e.target.value as RemotePref })}>
            <option value="any">Any</option><option value="remote">Remote only</option><option value="hybrid">Hybrid</option><option value="onsite">On-site</option>
          </select>
        </label>
        <label className="block text-sm font-medium">
          <span className="flex justify-between">Minimum salary <span className="font-mono text-primary">{prefs.minSalary ? `$${Math.round(prefs.minSalary / 1000)}k` : "Any"}</span></span>
          <input type="range" min={0} max={260000} step={5000} value={prefs.minSalary} onChange={(e) => setPref({ minSalary: Number(e.target.value) })} className="mt-2 w-full accent-[var(--primary)]" />
          <span className="block text-xs font-normal text-muted-foreground">Uses the top of the posted range. Listings without salary appear when set to Any.</span>
        </label>
      </div>
    </div>
  );
}

function JobCard({ job, fit }: { job: Job; fit: Fit | null }) {
  const navigate = useNavigate({ from: "/" });
  const saved = useStore((s) => s.applications.some((a) => a.jobId === job.id));
  return (
    <motion.article layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border bg-card p-5 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl">
      <div className="flex items-start gap-4">
        {fit ? <ScoreRing score={fit.score} /> : <div className="grid size-16 shrink-0 place-items-center rounded-full border border-dashed text-[10px] font-medium uppercase text-muted-foreground">No CV</div>}
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-semibold leading-snug">{job.title}</h3>
          <p className="text-sm text-muted-foreground">{job.company} · {job.location} · <span className="capitalize">{job.workplace}</span> · <span className="font-mono">{job.salaryMax ? `$${Math.round(job.salaryMin / 1000)}k–$${Math.round(job.salaryMax / 1000)}k` : "Salary not listed"}</span></p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {job.live && job.sources.map((s) => (
              <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="rounded-full border px-2.5 py-0.5 text-xs font-medium transition-all duration-300 hover:border-primary hover:text-primary">
                {s.source} ↗
              </a>
            ))}
            {job.sources.length > 1 && <span className="rounded-full bg-info/15 px-2.5 py-0.5 text-xs font-medium text-info">merged {job.sources.length} posts</span>}
            {job.autofill && <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-accent-foreground">Application answer templates</span>}
            {job.live ? <span className="rounded-full bg-success/15 px-2.5 py-0.5 text-xs font-medium text-success">Live · posted {job.posted}</span> : <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">Sample listing</span>}
          </div>
        </div>
      </div>
      <p className="mt-3 line-clamp-3 text-sm">{job.summary}</p>
      {fit && (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-success">Evidence from your résumé</p>
            <ul className="mt-2 space-y-2">
              {groupEvidence(fit.evidence).slice(0, 3).map((e) => (
                <li key={e.quote} className="border-l-2 border-success pl-3 text-xs"><span className="font-semibold">{e.skills.join(", ")}:</span> <span className="text-muted-foreground">"{e.quote}"</span></li>
              ))}
              {!fit.evidence.length && <li className="text-xs text-muted-foreground">No direct evidence found for the listed requirements.</li>}
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-warning-foreground dark:text-warning">Missing qualifications</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {fit.missing.map((m) => <span key={m} className="rounded-md bg-warning/15 px-2 py-0.5 text-xs font-medium">{m}</span>)}
              {!fit.missing.length && <span className="text-xs text-muted-foreground">You cover every listed requirement.</span>}
            </div>
            {fit.prefNotes.map((n) => <p key={n} className="mt-2 text-xs text-muted-foreground">• {n}</p>)}
          </div>
        </div>
      )}
      <div className="mt-5 flex flex-wrap gap-2">
        <button
          onClick={() => { setState({ selectedJobId: job.id }); saveApplication(job.id, "Preparing"); navigate({ search: { view: "review" }, hash: "workspace" }); }}
          className="rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-all duration-300 hover:scale-105 hover:bg-primary/90"
        >
          Tailor application
        </button>
        <button disabled={saved} onClick={() => saveApplication(job.id)} className="rounded-lg border px-5 py-2.5 text-sm font-medium transition-all duration-300 hover:bg-muted disabled:opacity-60">
          {saved ? "Tracking" : "Save to tracker"}
        </button>
        {job.live && <a href={job.primaryUrl} target="_blank" rel="noreferrer" className="link-slide px-2 py-2.5 text-sm font-medium text-muted-foreground hover:text-foreground">Original posting ↗</a>}
      </div>
    </motion.article>
  );
}

export function FindJobs() {
  const resume = useStore((s) => s.resume);
  const prefs = useStore((s) => s.prefs);
  const query = useStore((s) => s.query);
  const [draft, setDraft] = useState(query);
  useEffect(() => setDraft(query), [query]);
  const { visible: jobs, duplicates, listingCount, portals } = useJobs();
  const results = useMemo(() => {
    const role = prefs.role.trim().toLowerCase();
    const roleMatch = ({ title }: Job) => role && (testingRole.test(role) ? testingRole.test(title) : title.toLowerCase().includes(role));
    return jobs
        .filter((j) => matchesCountry(j, prefs.country ?? "") && matchesQuery(j, query)
          && (prefs.remote === "any" || j.workplace === prefs.remote)
          && (!prefs.minSalary || j.salaryMax >= prefs.minSalary))
        .map((j) => ({ job: j, fit: scoreJob(j, resume, prefs) }))
        .sort((a, b) => Number(!!roleMatch(b.job)) - Number(!!roleMatch(a.job))
          || (b.fit?.score ?? 0) - (a.fit?.score ?? 0));
    },
    [jobs, query, resume, prefs],
  );

  return (
    <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
      <ResumePanel />
      <div className="min-w-0 space-y-4">
        <form onSubmit={(e) => { e.preventDefault(); setState({ query: draft }); }} className="rounded-2xl border bg-card p-3">
          <div className="flex min-w-0 gap-2">
            <input aria-label="Search jobs" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Search for jobs, e.g. remote SDET jobs in Canada" className={`${inputCls} min-w-0`} />
            <button className="shrink-0 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-all duration-300 hover:bg-primary/90">Search</button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5 px-1">
            {EXAMPLES.map((ex) => (
              <button type="button" key={ex} onClick={() => { setDraft(ex); setState({ query: ex }); }} className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground transition-all duration-300 hover:text-foreground">{ex}</button>
            ))}
            {query && <button type="button" onClick={() => { setDraft(""); setState({ query: "" }); }} className="rounded-full px-3 py-1 text-xs font-medium text-primary">Clear</button>}
          </div>
        </form>
        {import.meta.env.VITE_CONVEX_URL ? <LiveBoards /> : (
          <p className="rounded-lg border bg-card p-3 text-sm text-muted-foreground">Test site using sample listings. Job search, document drafts, and the tracker run in this browser.</p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-sm text-muted-foreground">
          <span><span className="font-mono font-semibold text-foreground">{results.length}</span> {results.length === 1 ? "role" : "roles"} · {listingCount} listings from {portals} portals · {duplicates} duplicates merged</span>
          {!resume && <span className="rounded-full bg-warning/15 px-3 py-1 text-xs font-medium text-foreground">Add a résumé to see fit scores</span>}
        </div>
        {results.length ? (
          results.map(({ job, fit }) => <JobCard key={job.id} job={job} fit={fit} />)
        ) : (
          <div className="rounded-2xl border border-dashed p-10 text-center">
            <p className="text-lg font-semibold">{query ? `No roles match “${query}”` : "No roles match these filters"}</p>
            <p className="mt-1 text-sm text-muted-foreground">Try fewer keywords or change the country, workplace, or salary filters.</p>
            <button onClick={() => { setDraft(""); setState({ query: "", prefs: { ...prefs, country: "", remote: "any", minSalary: 0 } }); }} className="mt-4 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">Show all roles</button>
          </div>
        )}
      </div>
    </div>
  );
}
