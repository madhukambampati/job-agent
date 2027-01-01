import { FinanceNumberField as NumberField, FinanceOptions, useFinanceFormatting } from "../FinanceFormatting";
import { useState } from "react";
import { Button, downloadFile, useSettledOperation, useToolText } from "@platform/ui";
import { amortize } from "../engine";
import { card, grid, Note, Results } from "../ui";

/** Loan EMI and repayment schedule, with optional prepayment. */
export default function EmiCalculator() {
  const tx = useToolText();
  const { money, validNumber, digits } = useFinanceFormatting();
  const [amount, setAmount] = useState("500000");
  const [rate, setRate] = useState("9.5");
  const [years, setYears] = useState("5");
  const [extra, setExtra] = useState("");
  const [showAll, setShowAll] = useState(false);
  const p = validNumber(amount, { min: 1 }), r = validNumber(rate, { min: 0, max: 100 }), y = validNumber(years, { min: 1 / 12, max: 50 });
  const x = extra.trim() ? validNumber(extra, { min: 0 }) : 0;
  const months = y !== null ? Math.round(y * 12) : 0;
  const ok = p !== null && r !== null && y !== null && x !== null && months >= 1;
  const s = ok ? amortize(p, r, months, x, digits) : null;
  const rows = s ? (showAll ? s.rows : s.rows.slice(0, 12)) : [];
  const csv = () => s && downloadFile("loan-schedule.csv", ["Month,Payment,Interest,Principal,Balance", ...s.rows.map((r) => [r.month, r.payment.toFixed(digits), r.interest.toFixed(digits), r.principal.toFixed(digits), r.balance.toFixed(digits)].join(","))].join("\n"), "text/csv;charset=utf-8");
  const operation = useSettledOperation(s?.rows.length && Number.isFinite(s.totalPaid) && Number.isFinite(s.totalInterest) ? "success" : null);
  return (
    <div className="space-y-4">
      <FinanceOptions />
      <section aria-label={tx("Loan details")} onChangeCapture={() => operation.change()} className={card}>
        <div className={grid}>
          <NumberField label={tx("Loan amount")} value={amount} onChange={setAmount} min={1} />
          <NumberField label={tx("Interest rate (per year)")} value={rate} onChange={setRate} min={0} max={100} suffix="%" />
          <NumberField label={tx("Term (years)")} value={years} onChange={setYears} min={1 / 12} max={50} hint={tx("Decimals allowed: 1.5 = 18 months.")} />
        </div>
        <NumberField label={tx("Extra payment each month (optional)")} value={extra} onChange={setExtra} min={0} required={false} className="max-w-xs" />
      </section>
      {s && p !== null && r !== null && (
        <>
          <Results label={tx("Loan results")} items={[
            [tx("Monthly payment (EMI)"), money(s.rows[0]?.payment ?? 0)],
            [tx("Total interest"), money(s.totalInterest)],
            [tx("Total paid"), money(s.totalPaid)],
          ]} />
          {x ? <Note>{tx("With the extra payment the loan is repaid in {actual} months instead of {planned}.", { actual: s.rows.length, planned: months })}</Note> : null}
          <section aria-labelledby="sched" className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="sched" className="font-semibold">{tx("Repayment schedule")}</h2>
              <Button onClick={csv}>{tx("Download CSV")}</Button>
            </div>
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={tx("Repayment schedule table")}>
              <table className="w-full text-end text-sm tabular-nums">
                <thead><tr className="text-xs text-muted-foreground"><th scope="col" className="text-start">{tx("Month")}</th><th scope="col">{tx("Payment")}</th><th scope="col">{tx("Interest")}</th><th scope="col">{tx("Principal")}</th><th scope="col">{tx("Balance")}</th></tr></thead>
                <tbody>{rows.map((r) => <tr key={r.month} className="border-t"><td className="text-start">{r.month}</td><td>{money(r.payment)}</td><td>{money(r.interest)}</td><td>{money(r.principal)}</td><td>{money(r.balance)}</td></tr>)}</tbody>
              </table>
            </div>
            {s.rows.length > 12 && <Button variant="ghost" onClick={() => setShowAll(!showAll)}>{showAll ? tx("Show first 12 months") : tx("Show all {count} months", { count: s.rows.length })}</Button>}
          </section>
        </>
      )}
      <Note>{tx("Assumes a fixed rate, monthly payments and interest charged monthly on the remaining balance. Lenders' fees, insurance and rounding rules differ: their offer document is what counts.")}</Note>
    </div>
  );
}
