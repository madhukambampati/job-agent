import { useSettledOperation } from "@platform/ui";
import { FinanceNumberField as NumberField, FinanceOptions, useFinanceFormatting } from "../FinanceFormatting";
import { useState } from "react";
import { compound, simpleInterest } from "../engine";
import { card, grid, Note, Results } from "../ui";

const FREQ = [[1, "Yearly"], [2, "Half-yearly"], [4, "Quarterly"], [12, "Monthly"], [365, "Daily"]] as const;

/** Compound and simple interest, with optional monthly deposits. */
export default function InterestCalculator() {
  const { money, validNumber, digits } = useFinanceFormatting();
  const [mode, setMode] = useState<"compound" | "simple">("compound");
  const [principal, setPrincipal] = useState("10000");
  const [rate, setRate] = useState("7");
  const [years, setYears] = useState("10");
  const [perYear, setPerYear] = useState(12);
  const [monthly, setMonthly] = useState("");
  const p = validNumber(principal, { min: 0 }), r = validNumber(rate, { min: 0, max: 100 }), y = validNumber(years, { min: 1 / 12, max: 100 });
  const m = monthly.trim() ? validNumber(monthly, { min: 0 }) : 0;
  const ok = p !== null && r !== null && y !== null && m !== null;
  const c = ok && mode === "compound" ? compound({ principal: p, annualRatePct: r, years: y, perYear, monthly: m, digits }) : null;
  const s = ok && mode === "simple" ? simpleInterest(p, r, y) : null;
  const operation = useSettledOperation(Number.isFinite(c?.balance ?? s?.total) ? "success" : null);
  return (
    <div className="space-y-4">
      <FinanceOptions />
      <fieldset className="flex gap-4 text-sm" onChangeCapture={() => operation.change()}>
        <legend className="sr-only">Interest type</legend>
        {(["compound", "simple"] as const).map((v) => (
          <label key={v} className="flex items-center gap-1"><input type="radio" name="mode" className="accent-[var(--primary)]" checked={mode === v} onChange={() => setMode(v)} />{v === "compound" ? "Compound interest" : "Simple interest"}</label>
        ))}
      </fieldset>
      <section aria-label="Inputs" onChangeCapture={() => operation.change()} className={card}>
        <div className={grid}>
          <NumberField label="Starting amount" value={principal} onChange={setPrincipal} min={0} />
          <NumberField label="Interest rate (per year)" value={rate} onChange={setRate} min={0} max={100} suffix="%" />
          <NumberField label="Years" value={years} onChange={setYears} min={1 / 12} max={100} />
        </div>
        {mode === "compound" && (
          <div className={grid}>
            <label className="space-y-1 text-xs font-medium text-muted-foreground">Compounded
              <select className="block w-full rounded-lg border bg-background px-3 py-2 text-sm text-foreground" value={perYear} onChange={(e) => setPerYear(Number(e.target.value))}>
                {FREQ.map(([n, l]) => <option key={n} value={n}>{l}</option>)}
              </select>
            </label>
            <NumberField label="Monthly deposit (optional)" value={monthly} onChange={setMonthly} min={0} required={false} />
          </div>
        )}
      </section>
      {c && <>
        <Results label="Growth results" items={[["Final balance", money(c.exact.balance)], ["Total deposited", money(c.exact.deposits)], ["Interest earned", money(c.exact.interest)]]} />
        <div className="overflow-x-auto rounded-2xl border bg-card p-4" tabIndex={0} role="region" aria-label="Year by year">
          <table className="w-full text-end text-sm tabular-nums">
            <thead><tr className="text-xs text-muted-foreground"><th scope="col" className="text-start">Year</th><th scope="col">Deposited</th><th scope="col">Interest</th><th scope="col">Balance</th></tr></thead>
            <tbody>{c.rows.map((r) => <tr key={r.year} className="border-t"><td className="text-start">{r.year}</td><td>{money(r.exact.deposits)}</td><td>{money(r.exact.interest)}</td><td>{money(r.exact.balance)}</td></tr>)}</tbody>
          </table>
        </div>
      </>}
      {s && <Results label="Simple interest results" items={[["Interest", money(s.interest)], ["Total", money(s.total)]]} />}
      <Note>Uses the rate you enter for the whole period. Deposits are added at the end of each month. Real returns vary, and taxes and fees are not included; nothing here is a forecast or advice.</Note>
    </div>
  );
}
