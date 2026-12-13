import { useRef, useState } from "react";
import { Button, downloadFile, Field, inputClass, printElement } from "@platform/ui";
import { Quiz } from "@platform/techvisual/quiz";
import { courseById } from "../courses";
import { certificateStatus, courseMinutes, courseNotesMarkdown, courseProgress, enroll, lessonKey, nextLesson, PASS_MARK, recordScore, toggleProjectStep } from "../engine";
import { setProgress, setRemember, todayYmd, useProgress, useRemember } from "../store";
import { Bar, card, href, RememberToggle } from "../ui";

/** A course overview: chapters, quizzes, final assessment, project, interview questions, references, completion record. */
export default function CoursePage({ courseId }: { courseId: string }) {
  const c = courseById(courseId);
  const p = useProgress();
  const remember = useRemember();
  const [name, setName] = useState("");
  const [showCert, setShowCert] = useState(false);
  const certRef = useRef<HTMLDivElement>(null);
  if (!c) return <p role="alert">This course doesn't exist. <a className="underline" href={href("learn")}>See all courses</a>.</p>;
  const cp = courseProgress(c, p), nx = nextLesson(c, p), cert = certificateStatus(c, p);
  const today = todayYmd();
  const projectDone = p.projects[c.id] ?? [];
  return (
    <article className="space-y-5">
      <header className="space-y-2">
        <p className="text-sm text-muted-foreground"><a className="underline" href={href("learn")}>Learning Academy</a> · {c.category} · {c.level} · about {Math.round(courseMinutes(c) / 5) * 5} minutes of reading plus exercises</p>
        <h1 className="font-display text-3xl font-semibold">{c.title}</h1>
        <p>{c.summary}</p>
        <Bar pct={cp.pct} label="Course progress" />
        <p className="text-sm">{cp.done} of {cp.total} lessons done</p>
        <div className="flex flex-wrap gap-2">
          {nx ? <a className="inline-flex rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground" href={href(`learn/${c.id}/${nx.id}`)} onClick={() => setProgress((x) => enroll(x, c.id))}>{cp.done ? `Continue: ${nx.title}` : "Start the course"}</a> : <p className="font-medium">All lessons done.</p>}
          <Button onClick={() => downloadFile(`${c.id}-notes.md`, courseNotesMarkdown(c, p.notes), "text/markdown;charset=utf-8")}>Download notes (Markdown)</Button>
        </div>
        <RememberToggle on={remember} set={setRemember} />
      </header>
      <div className="grid gap-4 md:grid-cols-2">
        <section aria-labelledby="co-obj" className={card}><h2 id="co-obj" className="font-semibold">What you'll learn</h2><ul className="list-disc space-y-1 ps-5 text-sm">{c.objectives.map((o) => <li key={o}>{o}</li>)}</ul></section>
        <section aria-labelledby="co-pre" className={card}><h2 id="co-pre" className="font-semibold">Before you start</h2><ul className="list-disc space-y-1 ps-5 text-sm">{c.prerequisites.map((o) => <li key={o}>{o}</li>)}</ul></section>
      </div>
      {c.chapters.map((ch, ci) => {
        const qk = `${c.id}/${ch.id}`;
        return (
          <section key={ch.id} aria-labelledby={`ch-${ch.id}`} className={card}>
            <h2 id={`ch-${ch.id}`} className="font-semibold">Chapter {ci + 1}: {ch.title}</h2>
            <ol className="space-y-1">
              {ch.lessons.map((l) => {
                const done = !!p.completed[lessonKey(c.id, l.id)];
                return <li key={l.id} className="flex items-center gap-2 text-sm"><span aria-hidden="true" className={done ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground"}>{done ? "✓" : "○"}</span><a className="underline" href={href(`learn/${c.id}/${l.id}`)}>{l.title}</a><span className="text-muted-foreground">· {l.minutes} min{done ? " · done" : ""}</span></li>;
              })}
            </ol>
            <details>
              <summary className="cursor-pointer text-sm font-medium">Chapter quiz ({ch.quiz.length} questions){p.scores[qk] ? ` · best ${p.scores[qk].best}%` : ""}</summary>
              <div className="mt-2"><Quiz title={`Chapter ${ci + 1} quiz`} questions={ch.quiz} onScore={(s) => setProgress((x) => recordScore(enroll(x, c.id), qk, s.pct, today))} /></div>
            </details>
          </section>
        );
      })}
      <section aria-labelledby="co-final" className={card}>
        <h2 id="co-final" className="font-semibold">Final assessment</h2>
        <p className="text-sm">{c.final.length} questions across the whole course. Pass mark: {PASS_MARK}%.{p.scores[`${c.id}/final`] ? ` Your best: ${p.scores[`${c.id}/final`].best}%.` : ""}</p>
        <details><summary className="cursor-pointer text-sm font-medium">Take the final assessment</summary><div className="mt-2"><Quiz title="Final assessment" questions={c.final} onScore={(s) => setProgress((x) => recordScore(enroll(x, c.id), `${c.id}/final`, s.pct, today))} /></div></details>
      </section>
      <section aria-labelledby="co-proj" className={card}>
        <h2 id="co-proj" className="font-semibold">Guided project: {c.project.title}</h2>
        <p className="text-sm">{c.project.brief}</p>
        <ol className="space-y-1 text-sm">
          {c.project.steps.map((s, i) => <li key={i}><label className="flex items-start gap-2"><input type="checkbox" className="mt-0.5 accent-[var(--primary)]" checked={projectDone.includes(i)} onChange={() => setProgress((x) => toggleProjectStep(x, c.id, i))} /><span>{i + 1}. {s}</span></label></li>)}
        </ol>
        <p className="text-xs text-muted-foreground">{projectDone.length} of {c.project.steps.length} steps ticked. The project is for your own practice and portfolio; nobody grades it.</p>
      </section>
      <section aria-labelledby="co-int" className={card}>
        <h2 id="co-int" className="font-semibold">Interview questions</h2>
        {c.interview.map((q, i) => <details key={i} className="rounded border p-2"><summary className="cursor-pointer font-medium">{q.q}</summary><p className="mt-2 text-sm">{q.a}</p></details>)}
      </section>
      <section aria-labelledby="co-ref" className={card}>
        <h2 id="co-ref" className="font-semibold">References</h2>
        <ul className="list-disc ps-5 text-sm">{c.references.map((r) => <li key={r.url}><a className="inline-flex min-h-8 items-center underline underline-offset-2" href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a></li>)}</ul>
        <p className="text-xs text-muted-foreground">The course text is original. References are for further reading.</p>
      </section>
      <section aria-labelledby="co-cert" className={card}>
        <h2 id="co-cert" className="font-semibold">Completion record</h2>
        <p className="text-sm">A printable record that you finished this course on this website. It is <strong>not an accredited certificate</strong>: it is made on your device, nobody can verify it, and it isn't recognised by any employer, institution or government.</p>
        {cert.eligible ? (
          <>
            <Field label="Name to show on the record" hint="Used only on this page; never saved or sent.">{(f) => <input {...f} className={inputClass} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />}</Field>
            <Button variant="primary" disabled={!name.trim()} onClick={() => setShowCert(true)}>Create completion record</Button>
          </>
        ) : <ul aria-label="Still needed" className="list-disc ps-5 text-sm">{cert.missing.map((m) => <li key={m}>{m}</li>)}</ul>}
        {showCert && cert.eligible && (
          <>
            <div ref={certRef} data-testid="certificate" className="space-y-3 rounded-xl border-4 border-double border-slate-400 bg-white p-8 text-center text-slate-900">
              <p className="text-sm uppercase tracking-widest">Course completion record</p>
              <p className="text-3xl font-semibold">{name.trim()}</p>
              <p>completed all lessons of</p>
              <p className="text-xl font-semibold">{c.title}</p>
              <p>with a best final assessment score of {cert.score}% on {today}.</p>
              <p className="text-xs">Self-study record generated on the learner's device. Not accredited, not verified, and not an employer- or government-recognised credential.</p>
            </div>
            <Button onClick={() => printElement(certRef.current)}>Print or save as PDF</Button>
          </>
        )}
      </section>
    </article>
  );
}
