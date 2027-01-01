import { useState } from "react";
import { useSettledOperation, Field, inputClass, NumberField, validNumber } from "@platform/ui";
import { addDays, addMonths, between, fmtYmd, nextBirthday, parseYmd, toDays, todayYmd, weekday, weekdaysBetween } from "./engine";

const card = "space-y-3 rounded-2xl border bg-card p-4";
const DateInput = ({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) => (
  <Field label={label}>{(p) => <input {...p} type="date" className={inputClass} value={value} onChange={(e) => onChange(e.target.value)} />}</Field>
);

function durationPart(count: number, unit: "year" | "month" | "week" | "day" | "weekday", grouped = false) {
  return `${grouped ? count.toLocaleString() : count} ${unit}${count === 1 ? "" : "s"}`;
}

function calendarSpan({ years, months, days }: ReturnType<typeof between>) {
  return [durationPart(years, "year"), durationPart(months, "month"), durationPart(days, "day")].join(", ");
}

/** Age, the time between two dates, and adding or subtracting days, weeks, months and years. */
export default function DateCalculator() {
  const today = fmtYmd(todayYmd());
  const [birth, setBirth] = useState("2000-01-01");
  const [asOf, setAsOf] = useState(today);
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [base, setBase] = useState(today);
  const [amount, setAmount] = useState("30");
  const [unit, setUnit] = useState<"days" | "weeks" | "months" | "years">("days");
  const [sign, setSign] = useState<1 | -1>(1);
  const b = parseYmd(birth), a = parseYmd(asOf), f = parseYmd(from), t = parseYmd(to), s = parseYmd(base);
  const age = b && a && toDays(a) >= toDays(b) ? between(b, a) : null;
  const bd = b && a && age ? nextBirthday(b, a) : null;
  const span = f && t ? (toDays(f) <= toDays(t) ? between(f, t) : between(t, f)) : null;
  const n = validNumber(amount, { min: 0, max: 100000, integer: true });
  const added = s && n !== null ? (unit === "days" ? addDays(s, sign * n) : unit === "weeks" ? addDays(s, sign * n * 7) : addMonths(s, sign * n * (unit === "years" ? 12 : 1))) : null;
  const ageOperation = useSettledOperation(!b || !a ? null : age ? "success" : "failure");
  const spanOperation = useSettledOperation(span ? "success" : null);
  const dateOperation = useSettledOperation(added ? "success" : null);
  return (
    <div className="space-y-4">
      <section aria-labelledby="age" onChangeCapture={() => ageOperation.change()} className={card}>
        <h2 id="age" className="font-semibold">Age</h2>
        <div className="grid gap-3 sm:grid-cols-2"><DateInput label="Date of birth" value={birth} onChange={setBirth} /><DateInput label="Age on" value={asOf} onChange={setAsOf} /></div>
        {age ? (
          <p className="text-lg" aria-live="polite">
            <strong>{calendarSpan(age)}</strong>
            <span className="block text-sm text-muted-foreground">
              {durationPart(age.totalMonths, "month", true)} · {durationPart(age.totalWeeks, "week", true)} · {durationPart(age.totalDays, "day", true)}. Born on a {weekday(b!)}.
              {bd && (bd.days === 0 ? ` Birthday today: turning ${bd.turning}.` : ` Next birthday in ${durationPart(bd.days, "day")} (turning ${bd.turning}, a ${weekday(bd.date)}).`)}
            </span>
          </p>
        ) : <p className="text-sm text-muted-foreground">Enter a date of birth on or before the "Age on" date.</p>}
      </section>
      <section aria-labelledby="between" onChangeCapture={() => spanOperation.change()} className={card}>
        <h2 id="between" className="font-semibold">Between two dates</h2>
        <div className="grid gap-3 sm:grid-cols-2"><DateInput label="Start date" value={from} onChange={setFrom} /><DateInput label="End date" value={to} onChange={setTo} /></div>
        {span && f && t && (
          <p aria-live="polite">
            <strong>{durationPart(span.totalDays, "day", true)}</strong> ({calendarSpan(span)}) · {durationPart(weekdaysBetween(f, t), "weekday", true)} (Monday to Friday, counting both dates; public holidays not removed)
          </p>
        )}
      </section>
      <section aria-labelledby="add" onChangeCapture={() => dateOperation.change()} className={card}>
        <h2 id="add" className="font-semibold">Add or subtract</h2>
        <div className="grid items-end gap-3 sm:grid-cols-4">
          <DateInput label="From date" value={base} onChange={setBase} />
          <label className="text-xs font-medium text-muted-foreground">Direction<select className={inputClass} value={sign} onChange={(e) => setSign(Number(e.target.value) as 1 | -1)}><option value={1}>Add</option><option value={-1}>Subtract</option></select></label>
          <NumberField label="Amount" value={amount} onChange={setAmount} min={0} max={100000} integer />
          <label className="text-xs font-medium text-muted-foreground">Unit<select className={inputClass} value={unit} onChange={(e) => setUnit(e.target.value as typeof unit)}><option value="days">Days</option><option value="weeks">Weeks</option><option value="months">Months</option><option value="years">Years</option></select></label>
        </div>
        {added && <p className="text-lg" aria-live="polite">Result: <strong>{fmtYmd(added)}</strong> ({weekday(added)})</p>}
        <p className="text-xs text-muted-foreground">Adding a month to the 31st lands on the last day of a shorter month.</p>
      </section>
    </div>
  );
}
