import { useState } from "react";
import { useSettledOperation, Button, inputClass, NumberField, toNumber, validNumber } from "@platform/ui";
import { weightedGrade } from "../engine";
import { card, fmt } from "../ui";

interface Row { name: string; weight: string; score: string }

/** Weighted course grade, and the score needed on the remaining work to reach a target. */
export default function GradeCalculator() {
  const [rows, setRows] = useState<Row[]>([{ name: "Assignments", weight: "20", score: "" }, { name: "Midterm", weight: "30", score: "" }, { name: "Final exam", weight: "50", score: "" }]);
  const [target, setTarget] = useState("75");
  // A mark is a percentage from 0 (up to 200 for bonus marks); a weight can't be negative (QA audit).
  const errors = rows.map((r) => ({
    weight: r.weight.trim() && validNumber(r.weight, { min: 0, max: 1000 }) === null ? "Enter a weight of 0 or more." : null,
    score: r.score.trim() && validNumber(r.score, { min: 0, max: 200 }) === null ? "Enter a mark from 0 to 200." : null,
  }));
  const comps = rows.map((r, i) => ({ name: r.name, weight: errors[i]!.weight ? 0 : toNumber(r.weight) ?? 0, score: r.score.trim() && !errors[i]!.score ? toNumber(r.score) : null }));
  const t = validNumber(target, { min: 0, max: 200 });
  const res = weightedGrade(comps, t ?? undefined);
  const operation = useSettledOperation(Number.isFinite(res.current) && !errors.some(e => e.score || e.weight) ? "success" : null);
  const set = (i: number, p: Partial<Row>) => {
    if (p.score !== undefined || p.weight !== undefined) {
      const row = { ...rows[i]!, ...p };
      if (row.score.trim() && (toNumber(row.weight) ?? 0) > 0) operation.change();
      else operation.cancel();
    }
    setRows(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));
  };
  return (
    <div className="space-y-4">
      <section aria-labelledby="parts" className={card}>
        <h2 id="parts" className="font-semibold">Assessments</h2>
        <p className="text-sm text-muted-foreground">Enter each part's weight and your mark as a percentage. Leave the mark empty for work not yet marked.</p>
        <ul className="space-y-2">
          {rows.map((r, i) => (
            <li key={i} className="flex flex-wrap items-end gap-2">
              <label className="min-w-36 flex-1 text-xs text-muted-foreground">Assessment<input className={inputClass} value={r.name} onChange={(e) => set(i, { name: e.target.value })} /></label>
              <label className="w-28 text-xs text-muted-foreground">Weight of {r.name || "part"} (%)<input inputMode="decimal" className={inputClass} value={r.weight} aria-invalid={!!errors[i]!.weight} aria-describedby={errors[i]!.weight ? `w-err-${i}` : undefined} onChange={(e) => set(i, { weight: e.target.value })} /></label>
              <label className="w-28 text-xs text-muted-foreground">Mark for {r.name || "part"} (%)<input inputMode="decimal" className={inputClass} value={r.score} aria-invalid={!!errors[i]!.score} aria-describedby={errors[i]!.score ? `s-err-${i}` : undefined} onChange={(e) => set(i, { score: e.target.value })} /></label>
              <Button variant="ghost" aria-label={`Remove ${r.name || "part"}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}>×</Button>
              {errors[i]!.weight && <p id={`w-err-${i}`} role="alert" className="basis-full text-sm text-destructive">{r.name || "This part"}: {errors[i]!.weight}</p>}
              {errors[i]!.score && <p id={`s-err-${i}`} role="alert" className="basis-full text-sm text-destructive">{r.name || "This part"}: {errors[i]!.score}</p>}
            </li>
          ))}
        </ul>
        <Button onClick={() => setRows([...rows, { name: "", weight: "", score: "" }])} disabled={rows.length >= 40}>Add assessment</Button>
        {Math.abs(res.totalWeight - 100) > 1e-9 && res.totalWeight > 0 && <p className="text-sm text-amber-700 dark:text-amber-400">Weights add up to {fmt(res.totalWeight, 1)}%, not 100%. Results are scaled to the total.</p>}
      </section>
      <section aria-label="Grade results" className={card}>
        <NumberField label="Target final grade (%)" value={target} onChange={setTarget} min={0} max={200} className="max-w-xs" />
        <dl className="grid gap-3 sm:grid-cols-3">
          <div><dt className="text-xs text-muted-foreground">Average so far</dt><dd className="text-xl font-semibold">{res.current === null ? "—" : `${fmt(res.current, 1)}%`}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Secured towards the final grade</dt><dd className="text-xl font-semibold">{fmt(res.secured, 1)}%</dd></div>
          <div><dt className="text-xs text-muted-foreground">Needed on the rest</dt><dd className="text-xl font-semibold">{res.needed === null ? "—" : `${fmt(Math.max(0, res.needed), 1)}%`}</dd></div>
        </dl>
        {res.needed !== null && res.needed > 100 && <p className="text-sm">Scoring 100% on all remaining work gives a final grade of {fmt(res.finalIfPerfect, 1)}%.{" "}
          {res.needed > 200 ? "This target exceeds the calculator’s 200% mark limit." : "Reaching the target requires extra credit."}</p>}
        {res.needed !== null && res.needed <= 0 && <p className="text-sm">You have already secured the target.</p>}
      </section>
    </div>
  );
}
