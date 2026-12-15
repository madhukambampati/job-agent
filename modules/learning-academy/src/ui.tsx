import { Fragment, Suspense, type ReactNode } from "react";
import { Playground } from "@platform/techvisual/playground";
import { Quiz } from "@platform/techvisual/quiz";
import { labById } from "@platform/techvisual/labs";
import { useSavingWarning } from "./store";
import type { Block } from "./types";

export const BASE = (import.meta.env.BASE_URL as string | undefined) ?? "/";
export const href = (path: string) => `${BASE}${path.replace(/^\//, "")}`;
export const card = "space-y-3 rounded-2xl border bg-card p-4";

/** `code` and **bold** only; everything else is plain text (no HTML is ever parsed). */
export function Rich({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  const re = /`([^`]+)`|\*\*([^*]+)\*\*/g;
  let last = 0, m: RegExpExecArray | null, k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(<Fragment key={k++}>{text.slice(last, m.index)}</Fragment>);
    parts.push(m[1] !== undefined ? <code key={k++} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.9em]">{m[1]}</code> : <strong key={k++}>{m[2]}</strong>);
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(<Fragment key={k++}>{text.slice(last)}</Fragment>);
  return <>{parts}</>;
}

export function BlockView({ b, onExercisePass }: { b: Block; onExercisePass?: () => void }) {
  switch (b.t) {
    case "p": return <p><Rich text={b.text} /></p>;
    case "h": return <h2 className="pt-2 text-lg font-semibold">{b.text}</h2>;
    case "list": { const L = b.ordered ? "ol" : "ul"; return <L className={`${b.ordered ? "list-decimal" : "list-disc"} space-y-1 ps-6`}>{b.items.map((x, i) => <li key={i}><Rich text={x} /></li>)}</L>; }
    case "code": return <figure>{b.caption && <figcaption className="text-xs font-medium text-muted-foreground">{b.caption}</figcaption>}<pre tabIndex={0} className="overflow-auto rounded-lg border bg-muted p-3 font-mono text-sm">{b.code}</pre></figure>;
    case "example": return <aside className="rounded-xl border-s-4 border-primary bg-card p-3"><p className="font-semibold">Example: {b.title}</p><p><Rich text={b.text} /></p></aside>;
    case "note": return <aside className="rounded-xl border-s-4 border-amber-500 bg-card p-3"><p><span className="font-semibold">Note: </span><Rich text={b.text} /></p></aside>;
    case "check": return <Quiz title="Quick check" questions={[b.q]} />;
    case "lab": {
      const lab = labById(b.id);
      if (!lab) return null;
      const I = lab.Interactive;
      return (
        <section aria-label={`Interactive: ${lab.title}`} className="space-y-2">
          <p className="font-semibold">Interactive: {lab.title}</p>
          <p className="text-sm text-muted-foreground">{b.why} <a className="underline" href={href(`techvisual/${lab.id}`)}>Open the full lab</a> for the failure and recovery scenarios.</p>
          <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}><I /></Suspense>
        </section>
      );
    }
    case "exercise": return (
      <section aria-label="Coding exercise" className="space-y-2">
        <p className="font-semibold">Exercise</p>
        <p><Rich text={b.prompt} /></p>
        <details className="text-sm"><summary className="cursor-pointer">Hint</summary><p className="mt-1"><Rich text={b.hint} /></p></details>
        <Playground label="Exercise playground" initial={b.starter} expected={b.expected} onPass={onExercisePass} />
      </section>
    );
  }
}

export function Bar({ pct, label }: { pct: number; label: string }) {
  return <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="h-2 rounded bg-muted"><div className="h-2 rounded bg-primary" style={{ width: `${pct}%` }} /></div>;
}

export function RememberToggle({ on, set }: { on: boolean; set: (v: boolean) => void }) {
  const warning = useSavingWarning();
  return (
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" className="mt-0.5 accent-[var(--primary)]" checked={on} onChange={(e) => set(e.target.checked)} />
      {warning && <span role="alert">{warning}</span>}
      <span>Remember my progress on this device <span className="block text-xs text-muted-foreground">Off by default: progress, scores, notes and bookmarks then last only until you close or reload the page. Turning it off deletes the saved copy.</span></span>
    </label>
  );
}
