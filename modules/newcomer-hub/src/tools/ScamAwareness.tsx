import { useState } from "react";
import { resourceById } from "../directory";
import { scamAdvice, SCAM_KINDS, SIGNS, type ScamKind } from "../engine";
import { card, Disclaimer, SourceLink } from "../components";

const ADVICE = {
  none: "None of these signs ticked. That doesn't prove it's genuine: still never pay for a place you haven't seen or a job offer.",
  caution: "One warning sign. Slow down and check independently: look up the organisation's official contact details yourself and ask them.",
  stop: "Several warning signs. Don't pay, and don't share your SIN, passport or bank details. Report it using the links below.",
} as const;

/** Warning signs of rental, job and impersonation scams, with an untracked self-check. */
export default function ScamAwareness() {
  const [kind, setKind] = useState<ScamKind>("rental");
  const [ticked, setTicked] = useState<string[]>([]);
  const a = scamAdvice(kind, ticked);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Tick the signs you've noticed. This is a checklist you fill in yourself, not a detector: nothing you tick is saved or sent anywhere.</p>
      <fieldset className={card}>
        <legend className="sr-only">What are you checking?</legend>
        <p className="font-semibold">What are you checking?</p>
        <div className="flex flex-wrap gap-3 text-sm">
          {(Object.keys(SCAM_KINDS) as ScamKind[]).map((k) => (
            <label key={k} className="flex items-center gap-1"><input type="radio" name="scam-kind" className="accent-[var(--primary)]" checked={kind === k} onChange={() => { setKind(k); setTicked([]); }} />{SCAM_KINDS[k]}</label>
          ))}
        </div>
      </fieldset>
      <section aria-labelledby="sc-signs" className={card}>
        <h2 id="sc-signs" className="font-semibold">Warning signs</h2>
        <ul className="space-y-2 text-sm">
          {SIGNS.filter((s) => s.kind === kind).map((s) => (
            <li key={s.id}><label className="flex items-start gap-2"><input type="checkbox" className="mt-0.5 accent-[var(--primary)]" checked={ticked.includes(s.id)} onChange={(e) => setTicked(e.target.checked ? [...ticked, s.id] : ticked.filter((x) => x !== s.id))} />{s.text}</label></li>
          ))}
        </ul>
        <p role="status" className={a.level === "stop" ? "text-sm font-medium text-destructive" : a.level === "caution" ? "text-sm font-medium text-amber-700 dark:text-amber-400" : "text-sm text-muted-foreground"}>{ADVICE[a.level]}</p>
      </section>
      <section aria-labelledby="sc-report" className={card}>
        <h2 id="sc-report" className="font-semibold">Report and learn more</h2>
        <ul className="space-y-2 text-sm">
          {["cafc", "ircc-fraud"].map((id) => { const r = resourceById(id)!; return <li key={id}><p>{r.summary}</p><SourceLink r={r} /></li>; })}
        </ul>
        <p className="text-sm">If you've lost money, also contact your bank right away, and your local police.</p>
      </section>
      <Disclaimer />
    </div>
  );
}
