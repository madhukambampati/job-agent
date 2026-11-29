import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useId, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useAction } from "convex/react";
import { api } from "../../convex/_generated/api";
import { scoreJob, useJobs, type Job } from "@/lib/match";
import { coverNote, download, parseContact, slug, tailorResume, ungroundedLines } from "@/lib/tailor";
import { markSubmitted, saveApplication, setDraft, useStore, type Draft, type Resume } from "@/lib/store";

const box = "w-full rounded-xl border bg-background p-4 font-mono text-[13px] leading-relaxed text-foreground focus:outline-none focus:ring-2 focus:ring-ring";
const field = "w-full rounded-lg border bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring";

function savePdf(title: string, text: string | string[], firstPartIsResume = true) {
  const parts = Array.isArray(text) ? text : [text];
  const w = window.open("", "_blank", "width=820,height=1000");
  if (!w) return;
  const escape = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const headings = /^(?:SUMMARY|SKILLS|EXPERIENCE|PROJECTS|EDUCATION|CERTIFICATIONS)$/;
  const content = parts.map((part, index) => {
    const isResume = index === 0 && firstPartIsResume;
    const lines = part.trim().split("\n");
    const body = lines.map((line, i) => {
      if (!line.trim()) return "";
      const safe = escape(line);
      if (isResume && i === 0) return `<h1>${safe}</h1>`;
      if (isResume && headings.test(line)) return `<h2>${safe}</h2>`;
      if (line.startsWith("• ")) return `<p class="bullet">${safe}</p>`;
      return `<p>${safe}</p>`;
    }).join("\n");
    return `<article>${body}</article>`;
  }).join("");
  w.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escape(title)}</title><style>
    @page{margin:0.65in}
    body{font:10.5pt/1.38 system-ui,sans-serif;color:#172033;margin:0;overflow-wrap:anywhere}
    article+article{break-before:page}
    h1{font-size:19pt;margin:0 0 .28em}
    h2{font-size:11pt;color:#243b55;border-bottom:1px solid #c4cfdb;margin:1em 0 .3em;break-after:avoid}
    p{margin:0 0 .35em;white-space:pre-wrap;orphans:2;widows:2}
    p.bullet{margin-left:1em;text-indent:-1em}
  </style></head><body>${content}</body></html>`);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 250);
}

function EmptyState({ title, body }: { title: string; body: string }) {
  const navigate = useNavigate({ from: "/" });
  return (
    <div className="dot-grid rounded-2xl border border-dashed p-12 text-center">
      <p className="text-xl font-semibold">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{body}</p>
      <button onClick={() => navigate({ search: { view: "find" }, hash: "workspace" })} className="mt-5 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-all duration-300 hover:scale-105">
        Go to Find Jobs
      </button>
    </div>
  );
}

function DocEditor({ label, file, value, original, resume, onChange, onReset }: { label: string; file: string; value: string; original: string; resume: Resume; onChange: (v: string) => void; onReset: () => void }) {
  const editorId = useId();
  const [copied, setCopied] = useState(false);
  const flagged = useMemo(() => ungroundedLines(value, resume), [value, resume]);
  const edited = value !== original;
  return (
    <div className="rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <label htmlFor={editorId} className="font-semibold">{label}</label>
          <p className="text-xs text-muted-foreground">{edited ? "Edited or AI-written" : "Built from your résumé lines"} · {value.split(/\s+/).filter(Boolean).length} words</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {edited && <button onClick={onReset} className="rounded-lg px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-muted">Reset</button>}
          <button onClick={() => { navigator.clipboard?.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="rounded-lg border px-3 py-2 text-xs font-medium hover:bg-muted">{copied ? "Copied" : "Copy"}</button>
          <button onClick={() => download(file, value)} className="rounded-lg border px-3 py-2 text-xs font-medium hover:bg-muted">Download .txt</button>
          <button onClick={() => savePdf(file.replace(/\.txt$/, ""), value, label === "Tailored résumé")} className="rounded-lg border px-3 py-2 text-xs font-medium hover:bg-muted">Save as PDF</button>
        </div>
      </div>
      <textarea id={editorId} value={value} onChange={(e) => onChange(e.target.value)} rows={label.includes("Cover") ? 12 : 16} className={`${box} mt-3`} />
      {flagged.length > 0 && (
        <div role="alert" className="mt-3 rounded-lg border border-warning/50 bg-warning/10 px-3 py-2 text-xs">
          <b>Check these lines:</b> they include numbers that aren't in your résumé.
          <ul className="mt-1 list-disc pl-4 text-muted-foreground">{flagged.slice(0, 3).map((f) => <li key={f}>{f}</li>)}</ul>
        </div>
      )}
    </div>
  );
}

interface Q { key: string; label: string; required: boolean; prefill?: string }

function questions(job: Job, resume: Resume, salary: number, location: string): Q[] {
  const c = parseContact(resume);
  return [
    { key: "name", label: "Full name", required: true, prefill: c.name },
    { key: "email", label: "Email", required: true, prefill: c.email },
    { key: "phone", label: "Phone", required: true, prefill: c.phone },
    { key: "location", label: "Current location", required: true, prefill: location || c.location },
    { key: "linkedin", label: "LinkedIn URL", required: false, prefill: c.linkedin },
    { key: "auth", label: "Are you legally authorized to work in this country?", required: true },
    { key: "sponsor", label: "Will you now or in the future require visa sponsorship?", required: true },
    { key: "salary", label: "Salary expectation", required: job.primarySource !== "Ashby", prefill: salary ? `$${Math.round(salary / 1000)}k` : undefined },
    { key: "start", label: "Earliest start date", required: false },
  ];
}

function ApplicationAnswers({ job, draft, resume, docs }: { job: Job; draft: Draft; resume: Resume; docs: string[] }) {
  const prefs = useStore((s) => s.prefs);
  const qs = useMemo(() => questions(job, resume, prefs.minSalary, prefs.location), [job, resume, prefs.minSalary, prefs.location]);
  const [clipboardError, setClipboardError] = useState(false);
  const [validationError, setValidationError] = useState("");

  const val = (q: Q) => draft.answers[q.key] ?? q.prefill ?? "";
  const answers = qs.map((q) => `${q.label}: ${val(q) || "(left blank)"}`).join("\n");

  function openForm(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError("");
    const phone = draft.answers.phone ?? qs.find((q) => q.key === "phone")?.prefill ?? "";
    const digits = phone.replace(/\D/g, "");
    if (phone.trim() && (!/^[+\d().\s-]+$/.test(phone) || digits.length < 7 || digits.length > 15)) {
      setValidationError("Enter a valid phone number with 7–15 digits.");
      event.currentTarget.querySelector<HTMLInputElement>('input[name="phone"]')?.focus();
      return;
    }
    saveApplication(job.id, "Preparing");
    setClipboardError(false);
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(answers).catch(() => setClipboardError(true));
    } else {
      setClipboardError(true);
    }
    if (job.live) window.open(job.primaryUrl, "_blank", "noopener");
  }

  return (
    <div className="rounded-2xl border bg-card p-5">
      <p className="font-semibold">Review answers for {job.primarySource}</p>
      <p className="mt-1 text-sm text-muted-foreground">{job.live ? "Paste your answers and submit on the employer’s site. Complete any sign-in or CAPTCHA there." : "This sample lets you practice preparing answers."}</p>
      <form className="mt-4 space-y-3" onSubmit={openForm}>
        {qs.map((q) => (
          <label key={q.key} className="block text-xs font-medium">
            {q.label} {job.live && q.required && <span aria-hidden="true" className="text-destructive">*</span>}
            <input name={q.key} type={q.key === "email" ? "email" : q.key === "phone" ? "tel" : "text"} required={job.live && q.required} value={val(q)} onChange={(e) => { setValidationError(""); setDraft(job.id, { answers: { ...draft.answers, [q.key]: e.target.value } }); }} className={`${field} mt-1 ${q.required && !val(q).trim() ? "border-warning" : ""}`} placeholder={q.required ? "Answer needed" : "Optional"} />
          </label>
        ))}
        <p className="text-xs text-muted-foreground">Attachments: {docs.join(", ")}</p>
        {clipboardError && (
          <label className="block text-xs font-medium">
            Copy these answers manually
            <textarea readOnly value={answers} rows={5} className={`${field} mt-1`} />
          </label>
        )}
        {validationError && <p role="alert" className="text-xs text-destructive">{validationError}</p>}
        <button type="submit" className="w-full rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90">{job.live ? "Copy answers & open form" : "Copy sample answers"}</button>
      </form>
    </div>
  );
}

function ExternalModal({ job, docs, open, onClose, restoreFocus, onDownloadAll, onPdf }: {
  job: Job; docs: string[]; open: boolean; onClose: () => void; restoreFocus: () => void;
  onDownloadAll: () => void; onPdf: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl" onCloseAutoFocus={(event) => {
        event.preventDefault();
        restoreFocus();
      }}>
        <p className="font-mono text-xs uppercase tracking-widest text-primary">{job.primarySource}</p>
        <DialogTitle>{job.live ? "Apply on the original page" : "Preview a sample application"}</DialogTitle>
        <DialogDescription>{job.live ? `Download your documents, then finish the application on ${job.company}’s page.` : "Download your drafts or close this dialog to practice tracking the application."}</DialogDescription>
        <ul className="space-y-1.5 text-sm">{docs.map((d) => <li key={d} className="break-all rounded-lg bg-muted px-3 py-2 font-mono text-xs">{d}</li>)}</ul>
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2">
            <button onClick={onDownloadAll} className="rounded-lg border px-3 py-2 text-sm font-medium hover:bg-muted">Both as .txt</button>
            <button onClick={onPdf} className="rounded-lg border px-3 py-2 text-sm font-medium hover:bg-muted">Both as PDF</button>
          </div>
          {job.live && <a href={job.primaryUrl} target="_blank" rel="noreferrer" onClick={() => { saveApplication(job.id, "Preparing"); onClose(); }} className="rounded-lg bg-primary px-4 py-2 text-center text-sm font-semibold text-primary-foreground">Open employer form ↗</a>}
          <DialogClose className="px-4 py-2 text-sm text-muted-foreground hover:text-foreground">Cancel</DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function ReviewView() {
  const selected = useStore((s) => s.selectedJobId);
  const application = useStore((s) => s.applications.find((item) => item.jobId === s.selectedJobId));
  const resume = useStore((s) => s.resume);
  const prefs = useStore((s) => s.prefs);
  const drafts = useStore((s) => s.drafts);
  const [modal, setModal] = useState(false);
  const applyButton = useRef<HTMLButtonElement>(null);
  const { jobs } = useJobs();
  const tailorAI = useAction(api.ai.tailorApplication);
  const [aiState, setAiState] = useState<{ loading: boolean; error: string | null }>({ loading: false, error: null });
  const job = jobs.find((j) => j.id === selected);
  const fit = job ? scoreJob(job, resume, prefs) : null;
  const base = useMemo(() => {
    if (!job || !resume) return null;
    const f = scoreJob(job, resume, prefs);
    return { resume: tailorResume(resume, job), cover: coverNote(resume, job, prefs, f?.evidence ?? []) };
  }, [job, resume, prefs]);

  if (!job) return <EmptyState title="No application in review" body="Pick a match in Find Jobs and choose Tailor application to prepare a résumé and cover note for it." />;
  if (!resume || !base) return <EmptyState title="Upload your résumé first" body={`Documents for ${job.title} at ${job.company} are built only from what your résumé contains.`} />;

  const draft: Draft = { resume: drafts[job.id]?.resume || base.resume, cover: drafts[job.id]?.cover || base.cover, answers: drafts[job.id]?.answers ?? {} };
  const who = slug(parseContact(resume).name || "resume");
  const files = { resume: `${who}-resume-${slug(job.company)}.txt`, cover: `${who}-cover-note-${slug(job.company)}.txt` };
  const docs = [files.resume, files.cover];

  const confirmSubmission = () => {
    const answers = job.autofill
      ? questions(job, resume, prefs.minSalary, prefs.location)
          .map((q) => `${q.label}: ${(draft.answers[q.key] ?? q.prefill) || "(left blank)"}`)
          .join("\n")
      : undefined;
    markSubmitted(job.id, docs, {
      docs: [{ name: files.resume, text: draft.resume }, { name: files.cover, text: draft.cover }],
      answers,
      channel: "external",
    });
  };
  const downloadAll = () => { download(files.resume, draft.resume); setTimeout(() => download(files.cover, draft.cover), 300); };

  return (
    <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border bg-card p-6">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-primary">{job.primarySource}</p>
            <h3 className="mt-1 text-2xl font-semibold">{job.title}</h3>
            <p className="text-sm text-muted-foreground">{job.company} · {job.location}{fit ? ` · fit ${fit.score}/100` : ""}</p>
          </div>
          {import.meta.env.VITE_CONVEX_URL && (
          <div className="max-w-xs space-y-2 text-right">
            <button
              disabled={aiState.loading}
              onClick={async () => {
                setAiState({ loading: true, error: null });
                try {
                  const r = await tailorAI({
                    resumeText: resume.text,
                    job: { title: job.title, company: job.company, location: job.location, summary: job.summary, required: job.required, niceToHave: job.niceToHave },
                    missing: fit?.missing ?? [],
                    candidateLocation: prefs.location,
                  });
                  setDraft(job.id, { resume: r.resume, cover: r.cover, origin: "ai" });
                  setAiState({ loading: false, error: null });
                } catch (e) {
                  setAiState({ loading: false, error: e instanceof Error ? e.message.replace(/^.*Uncaught Error:\s*/, "").split("\n")[0] : "AI writing failed. Try again." });
                }
              }}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-all duration-300 hover:bg-primary/90 disabled:opacity-60"
            >
              {aiState.loading ? "Writing with AI…" : drafts[job.id]?.origin === "ai" ? "Rewrite with AI" : "Write with AI"}
            </button>
            <p className="text-xs text-muted-foreground">{drafts[job.id]?.origin === "ai" ? "Written by AI from your résumé only. Numbers not in your résumé are rejected and retried." : "Currently built from your own résumé lines. AI can rewrite it, using only facts you already have."}</p>
            {aiState.error && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-left text-xs text-destructive">{aiState.error}</p>}
          </div>
          )}
        </div>
        {fit && fit.missing.length > 0 && (
          <p className="rounded-xl border border-warning/50 bg-warning/10 px-4 py-3 text-sm"><b>Not in your résumé:</b> {fit.missing.join(", ")}. These are left out rather than invented.</p>
        )}
        <DocEditor label="Tailored résumé" file={files.resume} value={draft.resume} original={base.resume} resume={resume} onChange={(v) => setDraft(job.id, { resume: v })} onReset={() => setDraft(job.id, { resume: "", origin: "lines" })} />
        <DocEditor label="Cover note" file={files.cover} value={draft.cover} original={base.cover} resume={resume} onChange={(v) => setDraft(job.id, { cover: v })} onReset={() => setDraft(job.id, { cover: "", origin: "lines" })} />
      </div>
      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        {job.autofill ? (
          <ApplicationAnswers key={job.id} job={job} draft={draft} resume={resume} docs={docs} />
        ) : (
          <div className="rounded-2xl border bg-card p-5">
            <p className="font-semibold">Manual application</p>
            <p className="mt-1 text-sm text-muted-foreground">{job.live ? "Download your documents and apply on the employer’s site." : "Practice the application steps with this sample listing."}</p>
            <button ref={applyButton} onClick={() => setModal(true)} className="mt-4 w-full rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90">Prepare to apply</button>
          </div>
        )}
        {application?.submittedAt ? (
          <p className="rounded-xl border bg-card p-4 text-sm">Recorded as {application.status}. Follow-up set for {application.followUp}.</p>
        ) : (
          <div className="rounded-xl border bg-card p-4">
            <p className="text-sm text-muted-foreground">{job.live ? "After you submit on the employer’s site, confirm here to update your tracker." : "Mark this sample as applied to test your tracker."}</p>
            <button type="button" onClick={confirmSubmission} className="mt-3 w-full rounded-lg border px-4 py-2.5 text-sm font-semibold hover:bg-muted">{job.live ? "I submitted · Mark as applied" : "Mark sample as applied"}</button>
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button onClick={downloadAll} className="rounded-lg border px-4 py-2.5 text-sm font-medium transition-all duration-300 hover:bg-muted">Both as .txt</button>
          <button onClick={() => savePdf(`${who}-${slug(job.company)}-application`, [draft.resume, draft.cover])} className="rounded-lg border px-4 py-2.5 text-sm font-medium transition-all duration-300 hover:bg-muted">Both as PDF</button>
        </div>
        {job.live && <a href={job.primaryUrl} target="_blank" rel="noreferrer" className="block text-center text-sm font-medium text-muted-foreground hover:text-foreground">Original posting ↗</a>}
      </aside>
      <ExternalModal job={job} docs={docs} open={modal} onClose={() => setModal(false)} restoreFocus={() => applyButton.current?.focus()} onDownloadAll={downloadAll} onPdf={() => savePdf(`${who}-${slug(job.company)}-application`, [draft.resume, draft.cover])} />
    </div>
  );
}
