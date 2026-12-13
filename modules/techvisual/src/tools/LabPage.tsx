import { Suspense } from "react";
import { labById } from "../labs";
import { Quiz } from "../quiz";

const sec = "space-y-2 rounded-2xl border bg-card p-4";

/** One lab, in the brief's eight-part lesson shape. */
export default function LabPage({ id, onQuizScore }: { id: string; onQuizScore?: (pct: number) => void }) {
  const lab = labById(id);
  if (!lab) return <p role="alert">This lab doesn't exist. <a className="underline" href={`${(import.meta.env.BASE_URL as string | undefined) ?? "/"}techvisual`}>See all labs</a>.</p>;
  const { Interactive } = lab;
  return (
    <article className="space-y-4">
      <header className="space-y-1">
        <p className="text-sm text-muted-foreground">{lab.topic}</p>
        <h1 className="font-display text-2xl font-semibold">{lab.title}</h1>
        <p>{lab.summary}</p>
      </header>
      <section aria-labelledby="lab-1" className={sec}><h2 id="lab-1" className="font-semibold">1. The idea in everyday terms</h2><p>{lab.analogy}</p></section>
      <section aria-labelledby="lab-2" className={sec}><h2 id="lab-2" className="font-semibold">2. How it works</h2>{lab.explanation.map((p, i) => <p key={i}>{p}</p>)}</section>
      <section aria-labelledby="lab-3" className="space-y-2">
        <h2 id="lab-3" className="font-semibold">3–4. See it and experiment</h2>
        <ul className="list-disc space-y-1 ps-5 text-sm">{lab.experiment.map((e, i) => <li key={i}>{e}</li>)}</ul>
        <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the simulation…</p>}><Interactive /></Suspense>
      </section>
      <section aria-labelledby="lab-5" className={sec}><h2 id="lab-5" className="font-semibold">5. When it goes wrong</h2><p>{lab.failure}</p></section>
      <section aria-labelledby="lab-6" className={sec}><h2 id="lab-6" className="font-semibold">6. How it recovers</h2><p>{lab.recovery}</p></section>
      <section aria-labelledby="lab-7" className="space-y-2"><h2 id="lab-7" className="font-semibold">7. Check your understanding</h2><Quiz title={`${lab.title} quiz`} questions={lab.quiz} onScore={(s) => onQuizScore?.(s.pct)} /></section>
      <section aria-labelledby="lab-8" className={sec}>
        <h2 id="lab-8" className="font-semibold">8. Interview preparation</h2>
        {lab.interview.map((q, i) => <details key={i} className="rounded border p-2"><summary className="cursor-pointer font-medium">{q.q}</summary><p className="mt-2 text-sm">{q.a}</p></details>)}
      </section>
      <section aria-labelledby="lab-ref" className={sec}>
        <h2 id="lab-ref" className="font-semibold">References</h2>
        <ul className="list-disc ps-5 text-sm">{lab.references.map((r) => <li key={r.url}><a className="inline-flex min-h-8 items-center underline underline-offset-2" href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a></li>)}</ul>
      </section>
    </article>
  );
}
