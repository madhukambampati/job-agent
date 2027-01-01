import { useRef, useState } from "react";
import { useSettledOperation, Button, inputClass, NumberField, toNumber, useOptInStorage, validNumber } from "@platform/ui";
import { cgpa, EXAMPLE_SCALES, gpa, hasDuplicateGrades } from "../engine";
import { card, fmt } from "../ui";

// Existing saved scales use numbers. Preserve new entries as typed, including "9." and "-".
interface ScaleInput { grade: string; points: string | number }
interface Row { name: string; credits: string; grade: string }
interface Term { gpa: string; credits: string }

/** GPA from courses on the user's own grade scale, plus CGPA from term results. */
export default function GpaCalculator() {
  const [scaleId, setScaleId] = useOptInStorage<string>("student.gpa.scaleId", "letter-4", true);
  const [scale, setScale] = useOptInStorage<ScaleInput[]>("student.gpa.scale", EXAMPLE_SCALES["letter-4"].rows, true);
  const [rows, setRows] = useState<Row[]>([{ name: "Course 1", credits: "3", grade: "" }, { name: "Course 2", credits: "3", grade: "" }, { name: "Course 3", credits: "4", grade: "" }]);
  const [terms, setTerms] = useState<Term[]>([{ gpa: "", credits: "" }, { gpa: "", credits: "" }]);
  const [factor, setFactor] = useState("");
  const nextCourse = useRef(4);
  function addCourse() {
    while (rows.some(r => r.name.trim() === `Course ${nextCourse.current}`)) nextCourse.current++;
    setRows([...rows, { name: `Course ${nextCourse.current++}`, credits: "3", grade: "" }]);
  }
  const parsed = scale.map(r => {
    const raw = String(r.points).trim();
    const points = /^-?(?:\d+[.,]?\d*|[.,]\d+)$/.test(raw) ? Number(raw.replace(",", ".")) : NaN;
    return { grade: r.grade, points };
  });
  const invalidPoints = parsed.map((r, i) => (r.grade.trim() !== "" || String(scale[i]!.points).trim() !== "") && (!Number.isFinite(r.points) || r.points < 0));
  const activeScale = parsed.filter((r, i) => r.grade.trim() || invalidPoints[i]);
  const courses = rows.map((r) => ({ name: r.name, credits: toNumber(r.credits) ?? 0, grade: r.grade }));
  const res = gpa(courses, activeScale);
  const duplicates = hasDuplicateGrades(activeScale);
  const invalidScale = invalidPoints.some(Boolean);
  const filled = rows.filter((r) => r.grade.trim()).length;
  const termValues = terms.map((t) => ({ gpa: validNumber(t.gpa, { min: 0 }), credits: validNumber(t.credits, { min: 0 }) }));
  const termVals = termValues.filter((t): t is { gpa: number; credits: number } => t.gpa !== null && t.credits !== null && t.credits > 0);
  const cum = cgpa(termVals);
  const f = factor.trim() ? validNumber(factor, { min: 0 }) : null;
  const courseOperation = useSettledOperation(Number.isFinite(res.gpa) && res.skipped.every(i => !rows[i]!.grade) ? "success" : null);
  const completeTerms = terms.filter(t => t.gpa.trim() || t.credits.trim()).length === termVals.length;
  const termOperation = useSettledOperation(completeTerms && Number.isFinite(cum) ? "success" : null);
  const set = (i: number, p: Partial<Row>) => {
    if (p.grade || (p.credits && rows[i]!.grade)) courseOperation.change();
    else if (p.grade !== undefined || p.credits !== undefined) courseOperation.cancel();
    setRows(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));
  };
  const pickScale = (id: string) => { setScaleId(id); if (id !== "custom") setScale(EXAMPLE_SCALES[id].rows); };
  return (
    <div className="space-y-4">
      <section aria-labelledby="scale" className={card}>
        <h2 id="scale" className="font-semibold">Your grade scale</h2>
        <p className="text-sm text-muted-foreground">Institutions use different scales. Start from an example and change it to match your institution's official table.</p>
        <label className="block max-w-sm text-xs font-medium text-muted-foreground">Start from
          <select className={inputClass} value={scaleId} onChange={(e) => pickScale(e.target.value)}>
            {Object.entries(EXAMPLE_SCALES).map(([id, s]) => <option key={id} value={id}>{s.label}</option>)}
          </select>
        </label>
        <ul className="grid gap-2 sm:grid-cols-3" aria-label="Grade scale">
          {scale.map((r, i) => (
            <li key={i} className="flex items-end gap-1">
              <label className="w-20 text-xs text-muted-foreground">Grade<input className={inputClass} value={r.grade} onChange={(e) => { setScaleId("custom"); setScale(scale.map((x, j) => (j === i ? { ...x, grade: e.target.value } : x))); }} /></label>
              <label className="w-24 text-xs text-muted-foreground">Points for {r.grade || "grade"}<input inputMode="decimal" className={inputClass} value={String(r.points)} aria-invalid={invalidPoints[i]} aria-describedby={invalidPoints[i] ? "scale-error" : undefined} onChange={(e) => { setScaleId("custom"); setScale(scale.map((x, j) => (j === i ? { ...x, points: e.target.value } : x))); }} /></label>
              <Button variant="ghost" aria-label={`Remove grade ${r.grade}`} onClick={() => { setScaleId("custom"); setScale(scale.filter((_, j) => j !== i)); }}>×</Button>
            </li>
          ))}
        </ul>
        <Button onClick={() => { setScaleId("custom"); setScale([...scale, { grade: "", points: "" }]); }}>Add grade</Button>
        {duplicates && <p role="alert" className="text-sm text-destructive">Each grade must have a unique label. Rename or remove duplicate grades to calculate your GPA.</p>}
        {invalidScale && <p id="scale-error" role="alert" className="text-sm text-destructive">Grade points must be zero or a positive number. Correct the scale before calculating GPA.</p>}
      </section>
      <section aria-labelledby="courses" className={card}>
        <h2 id="courses" className="font-semibold">This term's courses</h2>
        <ul className="space-y-2">
          {rows.map((r, i) => (
            <li key={i} className="flex flex-wrap items-end gap-2">
              <label className="min-w-36 flex-1 text-xs text-muted-foreground">Course<input className={inputClass} value={r.name} onChange={(e) => set(i, { name: e.target.value })} /></label>
              <label className="w-24 text-xs text-muted-foreground">Credits for {r.name || `course ${i + 1}`}<input inputMode="decimal" className={inputClass} value={r.credits} aria-invalid={!!r.credits.trim() && !(courses[i]!.credits > 0)} aria-describedby={r.credits.trim() && !(courses[i]!.credits > 0) ? `credits-error-${i}` : undefined} onChange={(e) => set(i, { credits: e.target.value })} /></label>
              <label className="w-28 text-xs text-muted-foreground">Grade for {r.name || `course ${i + 1}`}
                <select className={inputClass} disabled={duplicates} value={r.grade} onChange={(e) => set(i, { grade: e.target.value })}>
                  <option value="">—</option>
                  {scale.filter((s) => s.grade.trim()).map((s, j) => <option key={j} value={s.grade}>{s.grade}</option>)}
                </select>
              </label>
              <Button variant="ghost" aria-label={`Remove ${r.name || `course ${i + 1}`}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}>×</Button>
              {r.credits.trim() && !(courses[i]!.credits > 0) && (
                <p role="alert" id={`credits-error-${i}`} className="basis-full text-sm text-destructive">
                  {r.name || `Course ${i + 1}`} is excluded. Enter credits greater than zero.
                </p>
              )}
            </li>
          ))}
        </ul>
        <Button onClick={addCourse} disabled={rows.length >= 60}>Add course</Button>
        <p className="text-lg font-semibold" aria-live="polite">GPA: {res.gpa === null ? "—" : fmt(res.gpa)} <span className="text-sm font-normal text-muted-foreground">over {fmt(res.credits, 1)} credits</span></p>
        {!duplicates && !invalidScale && filled > 0 && res.skipped.length > 0 && <p className="text-sm text-muted-foreground">{res.skipped.length} course{res.skipped.length === 1 ? " is" : "s are"} left out because a current grade and positive credits are required.</p>}
      </section>
      <section aria-labelledby="cgpa" onChangeCapture={() => termOperation.change()} className={card}>
        <h2 id="cgpa" className="font-semibold">Cumulative GPA (CGPA)</h2>
        <ul className="space-y-2">
          {terms.map((t, i) => (
            <li key={i} className="flex flex-wrap items-end gap-2">
              <NumberField label={`Term ${i + 1} GPA`} value={t.gpa} onChange={(v) => setTerms(terms.map((x, j) => (j === i ? { ...x, gpa: v } : x)))} min={0} required={false} className="w-36" />
              <NumberField label={`Term ${i + 1} credits`} value={t.credits} onChange={(v) => setTerms(terms.map((x, j) => (j === i ? { ...x, credits: v } : x)))} min={0} required={false} className="w-36" />
              {(t.gpa.trim() || t.credits.trim()) && (termValues[i]!.gpa === null || (termValues[i]!.credits ?? 0) <= 0) && (
                <p role="status" className="basis-full text-sm text-muted-foreground">Term {i + 1} is excluded from CGPA. Enter a nonnegative GPA and credits greater than zero.</p>
              )}
            </li>
          ))}
        </ul>
        <Button onClick={() => setTerms([...terms, { gpa: "", credits: "" }])} disabled={terms.length >= 16}>Add term</Button>
        <p className="text-lg font-semibold" aria-live="polite">CGPA: {cum === null ? "—" : fmt(cum)}</p>
      </section>
      <section aria-labelledby="pct" className={card}>
        <h2 id="pct" className="font-semibold">Convert to a percentage</h2>
        <p className="text-sm text-muted-foreground">There is no universal formula. Enter the multiplier your institution or the receiving organisation publishes (percentage = GPA × multiplier).</p>
        <NumberField label="Multiplier" value={factor} onChange={setFactor} min={0} required={false} className="max-w-xs" />
        {f !== null && (cum ?? res.gpa) !== null && <p className="font-semibold">{fmt((cum ?? res.gpa)! * f)}%</p>}
      </section>
    </div>
  );
}
