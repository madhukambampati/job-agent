import { useSettledOperation } from "@platform/ui";
import { FinanceNumberField as NumberField, FinanceOptions, useFinanceFormatting } from "../FinanceFormatting";
import { useState } from "react";
import { monthsToGoal, savingsDeposit } from "../engine";
import { card, grid, Note, Results } from "../ui";

function monthCount(count: number) {
  return `${count} ${count === 1 ? "month" : "months"}`;
}

function goalDuration(months: number) {
  const years = Math.floor(months / 12);
  return `${monthCount(months)} (${years} ${years === 1 ? "year" : "years"} ${monthCount(months % 12)})`;
}

/** How much to save each month for a goal, or how long a monthly amount takes. */
export default function SavingsPlanner() {
  const { money, validNumber, digits } = useFinanceFormatting();
  const [target, setTarget] = useState("100000");
  const [current, setCurrent] = useState("0");
  const [rate, setRate] = useState("0");
  const [months, setMonths] = useState("24");
  const [monthly, setMonthly] = useState("");
  const t = validNumber(target, { min: 1 }), c = validNumber(current, { min: 0 }), r = validNumber(rate, { min: 0, max: 100 });
  const m = validNumber(months, { min: 1, max: 1200, integer: true });
  const d = monthly.trim() ? validNumber(monthly, { min: 0 }) : null;
  const need = t !== null && c !== null && r !== null && m !== null ? savingsDeposit(t, c, r, m, digits) : null;
  const time = t !== null && c !== null && r !== null && d !== null ? monthsToGoal(t, c, r, d) : undefined;
  const operation = useSettledOperation(Number.isFinite(need) ? "success" : null);
  const duration = useSettledOperation(Number.isFinite(time) ? "success" : null);
  return (
    <div className="space-y-4">
      <FinanceOptions />
      <section aria-label="Goal" onChangeCapture={() => operation.change()} className={card}>
        <div className={grid}>
          <NumberField label="Goal amount" value={target} onChange={setTarget} min={1} />
          <NumberField label="Already saved" value={current} onChange={setCurrent} min={0} />
          <NumberField label="Interest rate (per year)" value={rate} onChange={setRate} min={0} max={100} suffix="%" hint="0 if the money isn't earning interest." />
        </div>
        <NumberField label="Months to reach it" value={months} onChange={setMonths} min={1} max={1200} integer className="max-w-xs" />
      </section>
      {need !== null && m !== null && <Results label="Monthly saving needed" items={[["Save each month", money(need)], ["Over", monthCount(m)]]} />}
      <section aria-label="Time to goal" onChangeCapture={() => duration.change()} className={card}>
        <NumberField label="Or: I can save this much each month" value={monthly} onChange={setMonthly} min={0} required={false} className="max-w-xs" />
        {time === null && <p className="text-sm">At this amount the goal isn't reached within 100 years.</p>}
        {typeof time === "number" && <p className="text-sm font-medium">You would reach the goal in {goalDuration(time)}.</p>}
      </section>
      <Note>Interest is compounded monthly at the rate you enter and deposits are made at the end of each month. Actual returns vary; this is arithmetic, not a promise.</Note>
    </div>
  );
}
