import { useSettledOperation } from "@platform/ui";
import { FinanceNumberField as NumberField, FinanceOptions, useFinanceFormatting } from "../FinanceFormatting";
import { useState } from "react";
import { convertPay, overtimePay, PERIODS, type Period } from "../engine";
import { card, grid, Note, Results } from "../ui";

const LABEL: Record<Period, string> = { hour: "Per hour", day: "Per day", week: "Per week", month: "Per month", year: "Per year" };

/** Converts pay between hourly, daily, weekly, monthly and yearly, and estimates overtime. */
export default function WageCalculator() {
  const { money, validNumber } = useFinanceFormatting();
  const [amount, setAmount] = useState("25");
  const [per, setPer] = useState<Period>("hour");
  const [hpw, setHpw] = useState("40");
  const [dpw, setDpw] = useState("5");
  const [wpy, setWpy] = useState("52");
  const [hours, setHours] = useState("45");
  const [threshold, setThreshold] = useState("40");
  const [mult, setMult] = useState("1.5");
  const a = validNumber(amount, { min: 0 }), h = validNumber(hpw, { min: 0.5, max: 168 }), d = validNumber(dpw, { min: 0.5, max: 7 }), w = validNumber(wpy, { min: 1, max: 53 });
  const conv = a !== null && h !== null && d !== null && w !== null ? convertPay(a, per, { hoursPerWeek: h, daysPerWeek: d, weeksPerYear: w }) : null;
  const wk = validNumber(hours, { min: 0, max: 168 }), th = validNumber(threshold, { min: 0, max: 168 }), mu = validNumber(mult, { min: 1, max: 5 });
  const ot = conv && wk !== null && th !== null && mu !== null ? overtimePay(wk, conv.hour, th, mu) : null;
  const operation = useSettledOperation(conv && PERIODS.every(p => Number.isFinite(conv[p])) ? "success" : null);
  const overtime = useSettledOperation(Number.isFinite(ot?.total) ? "success" : null);
  return (
    <div className="space-y-4">
      <FinanceOptions />
      <section aria-label="Pay details" onChangeCapture={() => operation.change()} className={card}>
        <div className={grid}>
          <NumberField label="Pay" value={amount} onChange={setAmount} min={0} />
          <label className="space-y-1 text-xs font-medium text-muted-foreground">Paid
            <select className="block w-full rounded-lg border bg-background px-3 py-2 text-sm text-foreground" value={per} onChange={(e) => setPer(e.target.value as Period)}>
              {PERIODS.map((p) => <option key={p} value={p}>{LABEL[p]}</option>)}
            </select>
          </label>
        </div>
        <div className={grid}>
          <NumberField label="Hours per week" value={hpw} onChange={setHpw} min={0.5} max={168} />
          <NumberField label="Days per week" value={dpw} onChange={setDpw} min={0.5} max={7} />
          <NumberField label="Paid weeks per year" value={wpy} onChange={setWpy} min={1} max={53} hint="52 if paid holidays count." />
        </div>
      </section>
      {conv && <Results label="Pay in each period" items={PERIODS.map((p) => [LABEL[p], money(conv[p])])} />}
      <section aria-labelledby="ot" onChangeCapture={() => overtime.change()} className={card}>
        <h2 id="ot" className="font-semibold">Overtime estimate (one week)</h2>
        <div className={grid}>
          <NumberField label="Hours worked this week" value={hours} onChange={setHours} min={0} max={168} />
          <NumberField label="Overtime starts after (hours)" value={threshold} onChange={setThreshold} min={0} max={168} />
          <NumberField label="Overtime multiplier" value={mult} onChange={setMult} min={1} max={5} suffix="×" />
        </div>
        {ot && <p className="text-sm" aria-live="polite">{ot.regularHours} regular hours: {money(ot.regularPay)} · {ot.overtimeHours} overtime hours: {money(ot.overtimePay)} · <strong>Total {money(ot.total)}</strong></p>}
      </section>
      <Note>Before tax and deductions. Overtime rules (thresholds, multipliers, daily limits) depend on your country, province or contract: enter the ones that apply to you. Nothing here is a statement of your legal entitlement.</Note>
    </div>
  );
}
