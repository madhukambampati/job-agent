import { useState } from "react";
import { useSettledOperation, NumberField, validNumber } from "@platform/ui";
import { attendance } from "../engine";
import { card, fmt, grid } from "../ui";

/** Attendance percentage and what it takes to reach or keep a minimum. */
export default function AttendanceCalculator() {
  const [held, setHeld] = useState("40");
  const [attended, setAttended] = useState("28");
  const [min, setMin] = useState("75");
  const h = validNumber(held, { min: 0, integer: true, max: 100000 }), a = validNumber(attended, { min: 0, integer: true, max: 100000 }), m = validNumber(min, { min: 0, max: 100 });
  const err = h !== null && a !== null && a > h ? "Attended can't be more than the classes held." : null;
  // With no classes held there is no percentage yet (QA audit: it used to show 100%).
  const r = h !== null && h > 0 && a !== null && m !== null && !err ? attendance(a, h, m) : null;
  const operation = useSettledOperation(err ? "failure" : Number.isFinite(r?.pct) ? "success" : null);
  return (
    <div className="space-y-4">
      <section aria-label="Attendance" onChangeCapture={() => operation.change()} className={card}>
        <div className={grid}>
          <NumberField label="Classes held so far" value={held} onChange={setHeld} min={0} integer />
          <NumberField label="Classes attended" value={attended} onChange={setAttended} min={0} integer />
          <NumberField label="Minimum required" value={min} onChange={setMin} min={0} max={100} suffix="%" hint="From your institution's rules." />
        </div>
        {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
        {h === 0 && !err && <p className="text-sm text-muted-foreground">No classes have been held yet, so there's no attendance percentage. Enter the classes held so far.</p>}
      </section>
      {r && m !== null && (
        <section aria-label="Attendance result" className={card} aria-live="polite">
          <p className="text-2xl font-semibold">{fmt(r.pct, 1)}%</p>
          {r.pct < m
            ? <p>{Number.isFinite(r.mustAttend) ? <>Attend the next <strong>{r.mustAttend}</strong> class{r.mustAttend === 1 ? "" : "es"} in a row to reach {m}%.</> : <>A 100% minimum can't be reached after missing a class.</>}</p>
            : <p>{Number.isFinite(r.canMiss) ? <>You can miss <strong>{r.canMiss}</strong> more class{r.canMiss === 1 ? "" : "es"} and stay at or above {m}% (if no other classes are held).</> : "No minimum is set."}</p>}
        </section>
      )}
      <p className="text-xs text-muted-foreground">Counts every class equally. Some institutions count labs or medical leave differently; check your own rules.</p>
    </div>
  );
}
