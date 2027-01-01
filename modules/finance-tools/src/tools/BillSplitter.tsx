import { FinanceNumberField as NumberField, FinanceOptions, useFinanceFormatting } from "../FinanceFormatting";
import { lazy, Suspense, useState } from "react";
import { useSettledOperation, Button, inputClass } from "@platform/ui";
import { splitBill } from "../engine";
import { card, grid, Note } from "../ui";

const SharedExpenses = lazy(() => import("./SharedExpenses"));

/** Two modes: one bill split evenly or by shares, or a group's shared expenses with who paid and who owes. */
export default function BillSplitter() {
  const [mode, setMode] = useState<"one" | "group">("one");
  return (
    <div className="space-y-4">
      <fieldset className="flex flex-wrap gap-4 text-sm">
        <legend className="sr-only">What do you want to split?</legend>
        <label className="flex items-center gap-2"><input type="radio" name="split-mode" className="accent-[var(--primary)]" checked={mode === "one"} onChange={() => setMode("one")} />Split one bill</label>
        <label className="flex items-center gap-2"><input type="radio" name="split-mode" className="accent-[var(--primary)]" checked={mode === "group"} onChange={() => setMode("group")} />Shared expenses (who paid, who owes)</label>
      </fieldset>
      {mode === "one" ? <OneBill /> : <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}><SharedExpenses /></Suspense>}
    </div>
  );
}

/** Splits a bill (plus an optional tip) evenly or by shares, to the cent. */
function OneBill() {
  const { money, validNumber, digits } = useFinanceFormatting();
  const [total, setTotal] = useState("1250");
  const [tip, setTip] = useState("0");
  const [people, setPeople] = useState<{ name: string; share: string }[]>([{ name: "Person 1", share: "1" }, { name: "Person 2", share: "1" }, { name: "Person 3", share: "1" }]);
  const t = validNumber(total, { min: 0 }), tp = validNumber(tip, { min: 0, max: 100 });
  const shares = people.map((p) => validNumber(p.share, { min: 0 }));
  const ok = t !== null && tp !== null && shares.every((s) => s !== null) && shares.some((s) => (s ?? 0) > 0);
  const res = ok ? splitBill(t, tp, people.length, shares as number[], digits) : null;
  const operation = useSettledOperation(res && Number.isFinite(res.grand) && res.shares.every(Number.isFinite) ? "success" : null);
  const set = (i: number, patch: Partial<{ name: string; share: string }>) => setPeople(people.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  return (
    <div className="space-y-4">
      <FinanceOptions />
      <section aria-label="Bill" onChangeCapture={() => operation.change()} className={card}>
        <div className={grid}>
          <NumberField label="Bill total" value={total} onChange={setTotal} min={0} />
          <NumberField label="Tip or service charge" value={tip} onChange={setTip} min={0} max={100} suffix="%" />
        </div>
      </section>
      <section aria-labelledby="people" className={card}>
        <h2 id="people" className="font-semibold">People</h2>
        <ul className="space-y-2">
          {people.map((p, i) => (
            <li key={i} className="flex flex-wrap items-end gap-2">
              <label className="flex-1 text-xs font-medium text-muted-foreground">Name
                <input className={inputClass} value={p.name} onChange={(e) => set(i, { name: e.target.value })} />
              </label>
              <NumberField label={`Shares for ${p.name || `person ${i + 1}`}`} value={p.share} onChange={(v) => { operation.change(); set(i, { share: v }); }} min={0} className="w-40" />
              <output aria-label={`${p.name || `Person ${i + 1}`} pays`} className="w-28 pb-2 text-end font-semibold tabular-nums">{res ? money(res.shares[i]) : "—"}</output>
              {people.length > 1 && <Button variant="ghost" aria-label={`Remove ${p.name || `person ${i + 1}`}`} onClick={() => setPeople(people.filter((_, j) => j !== i))}>×</Button>}
            </li>
          ))}
        </ul>
        <Button onClick={() => setPeople([...people, { name: `Person ${people.length + 1}`, share: "1" }])} disabled={people.length >= 50}>Add person</Button>
        {new Set(people.map((p) => p.name.trim().toLowerCase())).size < people.length && <p role="alert" className="text-sm text-destructive">Two people have the same name. Give everyone a different name so the amounts are clear.</p>}
        {res && <p className="text-sm font-medium">Total with tip: {money(res.grand)}</p>}
      </section>
      <Note>The bill and tip each round to the nearest currency unit, with halves rounded up. Leftover units go to the largest fractional shares so the payments add up exactly.</Note>
    </div>
  );
}
