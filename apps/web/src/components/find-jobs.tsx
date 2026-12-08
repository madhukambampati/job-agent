import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { inferRole, resumeSections, testingRole } from "@/lib/resume-text";
import { countries, groupEvidence, matchesCountry, matchesQuery, scoreJob, useJobs, type Fit, type Job } from "@/lib/match";
import { removeApplication, saveApplication, setState, useStore, type RemotePref } from "@/lib/store";
import { useCountry } from "@/lib/preferences";
import { careersCountryFor, passesSponsorFilter, SPONSOR_LABEL, type SponsorFilter } from "@platform/career-kit";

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

function ScoreRing({ score }: { score: number | null }) {
  const c = 2 * Math.PI * 22;
  const tone = score === null ? "text-muted-foreground" : score >= 75 ? "text-success" : score >= 50 ? "text-warning" : "text-destructive";
  return (
    <div role="img" aria-label={score === null ? "Add résumé to score" : `Estimated match ${score} out of 100`} title={score === null ? "Add résumé to score" : undefined} className={`relative grid size-14 shrink-0 place-items-center ${tone}`}>
      <svg viewBox="0 0 52 52" className="absolute inset-0 -rotate-90">
        <circle cx="26" cy="26" r="22" fill="none" stroke="currentColor" strokeOpacity="0.15" strokeWidth="5" />
        <circle cx="26" cy="26" r="22" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - (c * (score ?? 0)) / 100} />
      </svg>
      <span className="text-center font-display font-semibold leading-tight text-foreground">{score ?? "—"}<small className="block text-[10px] font-normal">match</small></span>
    </div>
  );
}

const inputCls = "w-full rounded-lg border bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring";

function resumeSkills(text: string): string[] {
  const skills = resumeSections(text).filter(({ title }) => title === "SKILLS")
    .flatMap(({ lines }) => lines.flatMap((line) => line.replace(/^[^:]+:\s*/, "").split(/[,;|]/)))
    .map((skill) => skill.trim().replace(/\.$/, ""))
    .filter((skill) => skill.length > 1 && skill.length <= 34);
  return [...new Set(skills)];
}

function ResumePanel() {
  const resume = useStore((s) => s.resume);
  const prefs = useStore((s) => s.prefs);
  const [siteCountry] = useCountry();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const skills = useMemo(() => resumeSkills(resume?.text ?? ""), [resume]);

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
    <div className="min-w-0 space-y-3 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:sticky lg:top-28 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto">
      <div className="rounded-2xl border bg-card p-5">
        <h3 className="text-base font-semibold">Your résumé</h3>
        <input id="resume-upload" ref={fileRef} type="file" accept=".pdf,.docx,.txt" aria-label="Upload résumé" className="sr-only" tabIndex={-1} onChange={(e) => { const f = e.target.files?.[0]; if (f) void handle(f); }} />
        {resume ? (
          <>
            <div className="mt-1 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium" title={resume.fileName}>{resume.fileName}</p>
                {inferRole(resume.text) && <p className="text-xs text-muted-foreground">{inferRole(resume.text)}</p>}
              </div>
              <button className="shrink-0 rounded px-2 py-1 text-sm font-medium text-primary focus-visible:ring-2" onClick={() => fileRef.current?.click()}>Replace</button>
            </div>
            {skills.length > 0 && <div className="mt-2 flex flex-wrap items-center gap-1" aria-label="Detected résumé skills">
              {skills.slice(0, 4).map((skill) => <span key={skill} className="rounded bg-muted px-2 py-1 text-xs">{skill}</span>)}
              {skills.length > 4 && <span className="text-xs text-muted-foreground">+{skills.length - 4} more</span>}
            </div>}
          </>
        ) : (
          <>
            <p className="mt-1 text-sm text-muted-foreground">PDF, DOCX, or TXT up to 5 MB. Read in your browser.</p>
            <button id="resume-upload-button" onClick={() => fileRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) void handle(f); }}
              className={`mt-3 w-full rounded-lg border-2 border-dashed px-3 py-4 text-sm font-semibold ${drag ? "border-primary bg-accent" : "hover:border-primary/60"}`}>
              Drop or choose a file
            </button>
            <button onClick={() => { setError(null); loadResume("maya-chen-resume.txt", 0, SAMPLE_RESUME); }} className="mt-2 w-full rounded-lg border px-3 py-2 text-sm font-medium hover:bg-muted">Try a sample résumé</button>
          </>
        )}
        {busy && <p role="status" className="mt-2 text-sm">Reading your résumé…</p>}
        {error && <p role="alert" className="mt-2 rounded-lg border border-destructive/40 bg-destructive/10 p-2 text-sm text-destructive">{error}</p>}
      </div>

      <details id="job-preferences" className="rounded-2xl border bg-card p-4">
        <summary className="cursor-pointer font-semibold">Filters and preferences</summary>
        <div className="mt-3 space-y-3">
        <label className="block text-sm font-medium">Target role
          <input aria-describedby="role-preference-hint" className={`${inputCls} mt-1.5`} placeholder="Optional" value={prefs.role} onChange={(e) => setPref({ role: e.target.value })} />
        </label>
        <p id="role-preference-hint" className="-mt-3 text-xs text-muted-foreground">Matching titles appear first.</p>
        <label className="block text-sm font-medium">Job country
          <select className={`${inputCls} mt-1.5`} value={prefs.country ?? careersCountryFor(siteCountry)} onChange={(e) => setPref({ country: e.target.value })}>
            <option value="">Any country</option>
            {countries.map(({ label, value }) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        {prefs.country === undefined && careersCountryFor(siteCountry) && <p className="-mt-3 text-xs text-muted-foreground">From your country setting. Change it here for Careers only.</p>}
        <label className="block text-sm font-medium">Visa sponsorship
          <select className={`${inputCls} mt-1.5`} value={prefs.sponsorship ?? "any"} onChange={(e) => setPref({ sponsorship: e.target.value as SponsorFilter })}>
            <option value="any">Show all roles</option>
            <option value="hide-unavailable">Hide roles that say no sponsorship</option>
            <option value="offered">Only roles that say sponsorship is offered or possible</option>
          </select>
          <span className="block text-xs font-normal text-muted-foreground">Read only from the posting's own words. Most postings don't say; relocation help is not sponsorship.</span>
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
      </details>
    </div>
  );
}

function JobCard({ job, fit, hasResume }: { job: Job; fit: Fit | null; hasResume: boolean }) {
  const navigate = useNavigate({ from: "/careers" });
  const saved = useStore((s) => s.applications.find((a) => a.jobId === job.id));
  return (
    <motion.article layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-xl border bg-card p-4">
      <div className="flex items-start gap-4">
        <ScoreRing score={fit?.score ?? null} />
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-semibold leading-snug">{job.title}</h3>
          <p className="text-sm text-muted-foreground">{job.company} · {job.location} · <span className="capitalize">{job.workplace}</span> · <span>{job.salaryMax ? `$${Math.round(job.salaryMin / 1000)}k–$${Math.round(job.salaryMax / 1000)}k` : "Salary not listed"}</span></p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {job.live && job.sources.map((s) => (
              <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="rounded-full border px-2.5 py-0.5 text-xs font-medium transition-all duration-300 hover:border-primary hover:text-primary">
                {s.source} ↗
              </a>
            ))}
            {job.sources.length > 1 && <span className="rounded-full bg-info/15 px-2.5 py-0.5 text-xs font-medium text-info">merged {job.sources.length} posts</span>}
            {job.autofill && <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">Answers prefilled</span>}
            <span title={job.sponsorship.quote ?? "Ask the employer before applying if you need a visa."} className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${job.sponsorship.status === "unavailable" ? "bg-destructive/10 text-destructive" : job.sponsorship.status === "unknown" ? "bg-muted text-muted-foreground" : "bg-info/15 text-info"}`}>Visa: {SPONSOR_LABEL[job.sponsorship.status].toLowerCase()}</span>
            {job.live ? <span className="rounded-full bg-success/15 px-2.5 py-0.5 text-xs font-medium text-success">Live · posted {job.posted}</span> : <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">Sample listing</span>}
          </div>
        </div>
      </div>
      <p className="mt-2 line-clamp-2 text-sm">{job.summary}</p>
      {job.sponsorship.quote && <p className="mt-1 text-xs text-muted-foreground">Posting says: “{job.sponsorship.quote}”</p>}
      {fit && <div className="mt-3 space-y-2 text-xs">
        {groupEvidence(fit.evidence).slice(0, 3).map(({ quote, skills }) => (
          <p key={quote} className="truncate" title={quote}><mark className="rounded bg-accent px-1 text-accent-foreground">{skills.join(", ")}</mark> <span className="text-muted-foreground">· {quote}</span></p>
        ))}
        <details>
          <summary className="w-fit cursor-pointer font-semibold text-primary">Show evidence</summary>
          <ul className="mt-2 space-y-2">
            {groupEvidence(fit.evidence).map(({ quote, skills }) => <li key={quote}><strong>{skills.join(", ")}</strong> · {quote}</li>)}
            {!fit.evidence.length && <li>No direct evidence found.</li>}
          </ul>
          <p className="mt-2 text-muted-foreground">{fit.missing.length ? `Missing qualifications: ${fit.missing.join(", ")}` : "You cover every listed requirement."}</p>
          {fit.prefNotes.filter((note) => note !== "Salary not listed").map((note) => <p key={note} className="mt-1 text-muted-foreground">{note}</p>)}
        </details>
      </div>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          onClick={() => {
            if (!hasResume) {
              const upload = document.getElementById("resume-upload-button");
              upload?.focus();
              upload?.click();
              return;
            }
            setState({ selectedJobId: job.id });
            saveApplication(job.id, "Preparing");
            void navigate({ search: { view: "review" }, hash: "workspace" });
          }}
          className={`rounded-lg px-3 py-2 text-sm font-semibold ${hasResume ? "bg-primary text-primary-foreground hover:bg-primary/90" : "border hover:bg-muted"}`}
        >
          {hasResume ? "Tailor application" : "Add résumé to tailor"}
        </button>
        <button onClick={() => {
          if (!saved) saveApplication(job.id);
          else if (window.confirm(`Remove ${job.title} from your tracker?`)) removeApplication(saved.id);
        }} title={saved ? "Remove from tracker" : undefined} aria-label={saved ? "Saved to tracker. Remove role" : undefined} className="rounded-lg border px-3 py-2 text-sm font-medium hover:bg-muted">
          {saved ? "✓ Saved" : "Save to tracker"}
        </button>
        {job.live && <a href={job.primaryUrl} target="_blank" rel="noreferrer" className="link-slide px-2 py-2.5 text-sm font-medium text-muted-foreground hover:text-foreground">Original posting ↗</a>}
      </div>
    </motion.article>
  );
}

export function FindJobs() {
  const includeSamples = useStore((s) => s.includeSamples);
  const resume = useStore((s) => s.resume);
  const prefs = useStore((s) => s.prefs);
  const query = useStore((s) => s.query);
  const [draft, setDraft] = useState(query);
  const [sort, setSort] = useState<"target" | "fit">("target");
  const examples = useMemo(() => {
    if (!resume) return EXAMPLES;
    const role = inferRole(resume.text);
    return [...new Set([role, ...resumeSkills(resume.text).slice(0, 2)].filter(Boolean))];
  }, [resume]);
  const setPref = (patch: Partial<typeof prefs>) => setState((state) => ({ prefs: { ...state.prefs, ...patch } }));
  const [siteCountry] = useCountry();
  const country = prefs.country ?? careersCountryFor(siteCountry);
  const sponsorship = prefs.sponsorship ?? "any";
  const activeFilters = [
    ...(country ? [{ label: country, remove: () => setPref({ country: "" }) }] : []),
    ...(sponsorship !== "any" ? [{ label: sponsorship === "offered" ? "Sponsorship offered" : "Hide no-sponsorship", remove: () => setPref({ sponsorship: "any" }) }] : []),
    ...(prefs.remote !== "any" ? [{ label: prefs.remote, remove: () => setPref({ remote: "any" }) }] : []),
    ...(prefs.minSalary ? [{ label: `$${Math.round(prefs.minSalary / 1000)}k+`, remove: () => setPref({ minSalary: 0 }) }] : []),
  ];
  useEffect(() => setDraft(query), [query]);
  const { visible: jobs, duplicates, listingCount, portals } = useJobs();
  const results = useMemo(() => {
    const role = prefs.role.trim().toLowerCase();
    const roleMatch = ({ title }: Job) => role && (testingRole.test(role) ? testingRole.test(title) : title.toLowerCase().includes(role));
    return jobs
        .filter((j) => matchesCountry(j, country) && matchesQuery(j, query)
          && passesSponsorFilter(j.sponsorship.status, sponsorship)
          && (prefs.remote === "any" || j.workplace === prefs.remote)
          && (!prefs.minSalary || j.salaryMax >= prefs.minSalary))
        .map((j) => ({ job: j, fit: scoreJob(j, resume, prefs) }))
        .sort((a, b) => (sort === "target" ? Number(!!roleMatch(b.job)) - Number(!!roleMatch(a.job)) : 0)
          || (b.fit?.score ?? 0) - (a.fit?.score ?? 0));
    },
    [jobs, query, resume, prefs, sort, country, sponsorship],
  );

  return (
    <div className="grid min-w-0 grid-cols-1 items-start gap-3 lg:grid-cols-[300px_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-4">
        <form onSubmit={(e) => { e.preventDefault(); setState({ query: draft }); }} className="rounded-xl border bg-card p-3 lg:col-start-2 lg:row-start-1">
          <div className="flex min-w-0 gap-2">
            <input aria-label="Search jobs" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Search for jobs, e.g. remote SDET jobs in Canada" className={`${inputCls} min-w-0`} />
            <button className="shrink-0 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-all duration-300 hover:bg-primary/90">Search</button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5 px-1">
            {examples.map((ex) => (
              <button type="button" key={ex} onClick={() => { setDraft(ex); setState({ query: ex }); }} className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground transition-all duration-300 hover:text-foreground">{ex}</button>
            ))}
            {query && <button type="button" onClick={() => { setDraft(""); setState({ query: "" }); }} className="rounded-full px-3 py-1 text-xs font-medium text-primary">Clear</button>}
          </div>
        </form>
        <ResumePanel />
        <div className="min-w-0 space-y-3 lg:col-start-2 lg:row-start-2">
          <section aria-labelledby="job-data-heading" className="rounded-xl border bg-card p-4 text-sm">
            <h2 id="job-data-heading" className="font-semibold">Job listings</h2>
            <p className="mt-1 text-muted-foreground">Live listings are not available yet. They will come from a scheduled public-data pipeline once each job source's terms have been checked. Until then you can try résumé matching on fictional samples.</p>
            <label className="mt-2 flex items-center gap-2 text-xs">
              <input type="checkbox" checked={includeSamples} onChange={(e) => setState({ includeSamples: e.target.checked })} className="accent-[var(--primary)]" />
              Show fictional sample listings (not real jobs)
            </label>
          </section>
          <div className="flex flex-wrap items-center gap-2 px-1 text-sm text-muted-foreground">
            <span><strong className="text-foreground">{results.length}</strong> {results.length === 1 ? "role" : "roles"}</span>
            {includeSamples && <span className="rounded bg-muted px-2 py-1 text-xs">Fictional samples</span>}
            <span className="text-xs">{listingCount} listings · {portals} sources{duplicates ? ` · ${duplicates} merged` : ""}</span>
            <label className="ms-auto flex items-center gap-2 text-xs">Sort
              <select value={sort} onChange={(e) => setSort(e.target.value === "fit" ? "fit" : "target")} className="rounded border bg-background px-2 py-1.5 text-foreground">
                <option value="target">Target role first</option><option value="fit">Best fit</option>
              </select>
            </label>
          </div>
          {activeFilters.length > 0 && <div className="flex flex-wrap gap-2" aria-label="Active filters">
            {activeFilters.map(({ label, remove }) => <button key={label} onClick={remove} aria-label={`Remove ${label} filter`} className="rounded-full border bg-card px-3 py-1 text-xs capitalize hover:bg-muted">{label} ×</button>)}
          </div>}
          <details id="scoring" className="scroll-mt-24 px-1 text-xs text-muted-foreground">
            <summary className="w-fit cursor-pointer font-medium text-primary">How fit scoring works</summary>
            <p className="mt-2">The score is an estimated match from your résumé's wording, not a prediction of the outcome. Required skills contribute up to 78 points, preferred skills up to 12, and workplace, salary, and location up to 10. Skills listed without supporting context earn partial credit. Roles with no listed skills score up to 50 based on preferences.</p>
          </details>
        {results.length ? (
          results.map(({ job, fit }) => <JobCard key={job.id} job={job} fit={fit} hasResume={!!resume} />)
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
