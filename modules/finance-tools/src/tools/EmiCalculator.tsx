import { useState } from "react";
import { Button, downloadFile, NumberField, validNumber } from "@platform/ui";
import { amortize, emi, money } from "../engine";
import { card, grid, Note, Results } from "../ui";

/** Loan EMI and repayment schedule, with optional prepayment. */
export default function EmiCalculator() {
  const [amount, setAmount] = useState("500000");
  const [rate, setRate] = useState("9.5");
  const [years, setYears] = useState("5");
  const [extra, setExtra] = useState("");
  const [showAll, setShowAll] = useState(false);
  const p = validNumber(amount, { min: 1 }), r = validNumber(rate, { min: 0, max: 100 }), y = validNumber(years, { min: 1 / 12, max: 50 });
  const x = extra.trim() ? validNumber(extra, { min: 0 }) : 0;
  const months = y !== null ? Math.round(y * 12) : 0;
  const ok = p !== null && r !== null && y !== null && x !== null && months >= 1;
  const s = ok ? amortize(p, r, months, x) : null;
  const rows = s ? (showAll ? s.rows : s.rows.slice(0, 12)) : [];
  const csv = () => s && downloadFile("loan-schedule.csv", ["Month,Payment,Interest,Principal,Balance", ...s.rows.map((r) => [r.month, r.payment.toFixed(2), r.interest.toFixed(2), r.principal.toFixed(2), r.balance.toFixed(2)].join(","))].join("\n"), "text/csv;charset=utf-8");
  return (
    <div className="space-y-4">
      <section aria-label="Loan details" className={card}>
        <div className={grid}>
          <NumberField label="Loan amount" value={amount} onChange={setAmount} min={1} />
          <NumberField label="Interest rate (per year)" value={rate} onChange={setRate} min={0} max={100} suffix="%" />
          <NumberField label="Term (years)" value={years} onChange={setYears} min={1 / 12} max={50} hint="Decimals allowed: 1.5 = 18 months." />
        </div>
        <NumberField label="Extra payment each month (optional)" value={extra} onChange={setExtra} min={0} required={false} className="max-w-xs" />
      </section>
      {s && p !== null && r !== null && (
        <>
          <Results label="Loan results" items={[
            ["Monthly payment (EMI)", money(emi(p, r, months) + (x ?? 0))],
            ["Total interest", money(s.totalInterest)],
            ["Total paid", money(s.totalPaid)],
          ]} />
          {x ? <Note>With the extra payment the loan is repaid in {s.rows.length} months instead of {months}.</Note> : null}
          <section aria-labelledby="sched" className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="sched" className="font-semibold">Repayment schedule</h2>
              <Button onClick={csv}>Download CSV</Button>
            </div>
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Repayment schedule table">
              <table className="w-full text-right text-sm tabular-nums">
                <thead><tr className="text-xs text-muted-foreground"><th scope="col" className="text-left">Month</th><th scope="col">Payment</th><th scope="col">Interest</th><th scope="col">Principal</th><th scope="col">Balance</th></tr></thead>
                <tbody>{rows.map((r) => <tr key={r.month} className="border-t"><td className="text-left">{r.month}</td><td>{money(r.payment)}</td><td>{money(r.interest)}</td><td>{money(r.principal)}</td><td>{money(r.balance)}</td></tr>)}</tbody>
              </table>
            </div>
            {s.rows.length > 12 && <Button variant="ghost" onClick={() => setShowAll(!showAll)}>{showAll ? "Show first 12 months" : `Show all ${s.rows.length} months`}</Button>}
          </section>
        </>
      )}
      <Note>Assumes a fixed rate, monthly payments and interest charged monthly on the remaining balance. Lenders' fees, insurance and rounding rules differ: their offer document is what counts.</Note>
    </div>
  );
}
