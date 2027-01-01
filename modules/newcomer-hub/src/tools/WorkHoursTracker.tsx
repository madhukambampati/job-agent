import { beginToolOperation } from "@platform/core";
import { useEffect, useRef, useState } from "react";
import { Button, downloadFile, Field, inputClass, NumberField, useRememberedFields, usePreference, validNumber } from "@platform/ui";
import { dailyHours, exceedsDay, IRCC_SOURCE, IRCC_TERM_LIMIT, parseHours, shiftsToCsv, weeklySummary, type BreakPeriod, type Shift, type WeekStatus } from "../engine";
import { card, Disclaimer } from "../components";

let n = 0;
const uid = () => globalThis.crypto?.randomUUID?.() ?? `s${Date.now().toString(36)}${(n++).toString(36)}`;
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const STATUS: Record<WeekStatus, [string, string]> = {
  within: ["Within your limit", "text-emerald-700 dark:text-emerald-400"],
  near: ["Close to your limit", "text-amber-700 dark:text-amber-400"],
  over: ["Over your limit", "text-destructive"],
  break: ["Scheduled break: no weekly limit", "text-emerald-700 dark:text-emerald-400"],
  "partly-break": ["Partly in a break: check the rules", "text-amber-700 dark:text-amber-400"],
};

/** Logs shifts and totals them per week against a limit you set. Nothing leaves the device; saving is opt-in. */
export default function WorkHoursTracker() {
  const { data: { shifts, breaks, limit }, remember, setRemember, edit, warning } = useRememberedFields({
    flag: "newcomer.hours.remember",
    keys: { shifts: "newcomer.hours.shifts", breaks: "newcomer.hours.breaks", limit: "newcomer.hours.limit" },
    initial: { shifts: [] as Shift[], breaks: [] as BreakPeriod[], limit: String(IRCC_TERM_LIMIT) },
  });
  const [startDay, setStartDay] = usePreference<string>("newcomer.hours.weekstart", "1", ["0", "1", "2", "3", "4", "5", "6"]);
  const [draft, setDraft] = useState({ date: today(), hours: "", employer: "", outsideCanada: false });
  const [brk, setBrk] = useState({ label: "", start: "", end: "" });
  const lim = validNumber(limit, { min: 0, max: 168 });
  const { weeks, invalid } = weeklySummary(shifts, breaks, lim ?? IRCC_TERM_LIMIT, Number(startDay));
  const totals = dailyHours(shifts);
  const overDays = [...totals].filter(([, hours]) => exceedsDay(hours)).map(([date]) => date);
  const draftHours = parseHours(draft.hours);
  const dayFull = exceedsDay((totals.get(draft.date) ?? 0) + (draftHours ?? 0));
  const hoursError = !draft.hours ? undefined : draftHours === null || draftHours === 0
    ? "Enter more than 0 and at most 24 hours."
    : dayFull ? "Shifts on this date would total more than 24 hours. Split overnight shifts across the two dates." : undefined;
  const draftOk = !dayFull && /^\d{4}-\d{2}-\d{2}$/.test(draft.date) && draftHours !== null && draftHours > 0;
  // Wait for the new shift to appear in the committed local ledger.
  const pending = useRef<{ operation: ReturnType<typeof beginToolOperation>; id: string } | null>(null);
  useEffect(() => {
    const row = pending.current;
    if (row && shifts.some(s => s.id === row.id)) row.operation.success();
    pending.current = null;
  }, [shifts]);
  const add = () => {
    if (!draftOk) return;
    const shift = { id: uid(), date: draft.date, hours: draft.hours.trim(), employer: draft.employer.trim(), outsideCanada: draft.outsideCanada || undefined };
    pending.current = { operation: beginToolOperation(), id: shift.id };
    edit(p => {
      if (exceedsDay((dailyHours(p.shifts).get(shift.date) ?? 0) + draftHours)) return p;
      return { ...p, shifts: [...p.shifts, shift].slice(-2000) };
    });
    setDraft({ ...draft, hours: "" });
  };
  const breakOk = /^\d{4}-\d{2}-\d{2}$/.test(brk.start) && /^\d{4}-\d{2}-\d{2}$/.test(brk.end) && brk.start <= brk.end;

  return (
    <div className="space-y-4">
      <section aria-labelledby="wh-rule" className="space-y-2 rounded-2xl border border-primary/40 bg-card p-4 text-sm">
        <h2 id="wh-rule" className="font-semibold">The rule this tracker starts from</h2>
        <p>IRCC's page says eligible international students may work off campus up to {IRCC_TERM_LIMIT} hours per week during regular academic terms, and unlimited hours during scheduled breaks such as winter and summer holidays or a reading week. Students are responsible for tracking their own hours, and remote work for an employer outside Canada doesn't count toward the limit.</p>
        <p className="text-xs text-muted-foreground">Source: <a className="underline" href={IRCC_SOURCE.url} target="_blank" rel="noopener noreferrer">{IRCC_SOURCE.title}</a> (page modified {IRCC_SOURCE.modified}, checked {IRCC_SOURCE.checked}). Your own permit conditions and your school's break dates decide what applies to you. If the rule changes, set your limit below.</p>
      </section>
      {warning && <p role="alert">{warning}</p>}
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5 accent-[var(--primary)]" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        <span>Remember my hours on this device <span className="block text-xs text-muted-foreground">Off by default. Turning it off deletes the saved copy.</span></span>
      </label>
      <section aria-labelledby="wh-set" className={card}>
        <h2 id="wh-set" className="font-semibold">Settings</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <NumberField label="Weekly limit during term" value={limit} onChange={value => edit(p => ({ ...p, limit: value }))} min={0} max={168} suffix="hours" />
          <Field label="Weeks start on">
            {(p) => <select {...p} className={inputClass} value={startDay} onChange={(e) => setStartDay(e.target.value)}>{DAYS.map((d, i) => <option key={d} value={String(i)}>{d}</option>)}</select>}
          </Field>
        </div>
      </section>
      <section aria-labelledby="wh-add" className={card}>
        <h2 id="wh-add" className="font-semibold">Add a shift</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Date">{(p) => <input {...p} type="date" className={inputClass} value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />}</Field>
          <Field label="Hours worked" error={hoursError}>{(p) => <input {...p} inputMode="decimal" className={inputClass} value={draft.hours} onChange={(e) => setDraft({ ...draft, hours: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") add(); }} />}</Field>
          <Field label="Employer (optional)">{(p) => <input {...p} className={inputClass} value={draft.employer} onChange={(e) => setDraft({ ...draft, employer: e.target.value })} />}</Field>
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5 accent-[var(--primary)]" checked={draft.outsideCanada} onChange={(e) => setDraft({ ...draft, outsideCanada: e.target.checked })} />
          <span>Remote work for an employer outside Canada <span className="block text-xs text-muted-foreground">Shown but not counted toward the limit.</span></span>
        </label>
        <Button variant="primary" onClick={add} disabled={!draftOk}>Add shift</Button>
      </section>
      <section aria-labelledby="wh-breaks" className={card}>
        <h2 id="wh-breaks" className="font-semibold">Scheduled breaks</h2>
        <p className="text-sm text-muted-foreground">Enter your school's official break dates. Hours on these days are shown separately and not counted toward the weekly limit.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Break name">{(p) => <input {...p} className={inputClass} value={brk.label} onChange={(e) => setBrk({ ...brk, label: e.target.value })} placeholder="Winter break" />}</Field>
          <Field label="First day">{(p) => <input {...p} type="date" className={inputClass} value={brk.start} onChange={(e) => setBrk({ ...brk, start: e.target.value })} />}</Field>
          <Field label="Last day" error={brk.start && brk.end && brk.end < brk.start ? "The last day must be on or after the first." : undefined}>{(p) => <input {...p} type="date" className={inputClass} value={brk.end} onChange={(e) => setBrk({ ...brk, end: e.target.value })} />}</Field>
        </div>
        <Button onClick={() => { const period = { id: uid(), label: brk.label.trim() || "Break", start: brk.start, end: brk.end }; edit(p => ({ ...p, breaks: [...p.breaks, period] })); setBrk({ label: "", start: "", end: "" }); }} disabled={!breakOk}>Add break</Button>
        {breaks.length > 0 && (
          <ul aria-label="Breaks" className="space-y-1 text-sm">
            {breaks.map((b) => <li key={b.id} className="flex items-center justify-between gap-2"><span>{b.label}: {b.start} to {b.end}</span><Button variant="ghost" aria-label={`Remove ${b.label}`} onClick={() => edit(p => ({ ...p, breaks: p.breaks.filter(x => x.id !== b.id) }))}>×</Button></li>)}
          </ul>
        )}
      </section>
      {lim === null && <p role="alert" className="text-sm text-destructive">The weekly limit isn't valid, so {IRCC_TERM_LIMIT} hours is used until you fix it.</p>}
      {overDays.length > 0 && <p role="alert" className="text-sm text-destructive">Saved shifts total more than 24 hours on {overDays.join(", ")}. Correct these shifts before relying on the totals.</p>}
      {invalid.length > 0 && <p role="alert" className="text-sm text-destructive">{invalid.length} shift{invalid.length === 1 ? " has" : "s have"} a date or hours that can't be read and {invalid.length === 1 ? "is" : "are"} left out.</p>}
      {weeks.length > 0 && (
        <section aria-labelledby="wh-weeks" className={card}>
          <h2 id="wh-weeks" className="font-semibold">Weekly totals</h2>
          <ul aria-label="Weeks" className="space-y-3">
            {weeks.map((w) => (
              <li key={w.start} className="rounded-xl border p-3 text-sm">
                <p className="font-medium">Week of {w.start} to {w.end} <span className={`ms-2 ${STATUS[w.status][1]}`}>{STATUS[w.status][0]}</span></p>
                <p className="tabular-nums">Counted: {w.counted} h of {lim ?? IRCC_TERM_LIMIT} h{w.status !== "break" && ` · ${w.remaining} h left`}{w.onBreak > 0 && ` · on break days: ${w.onBreak} h`}{w.excluded > 0 && ` · employer outside Canada: ${w.excluded} h`}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {shifts.length > 0 && (
        <section aria-labelledby="wh-shifts" className={card}>
          <h2 id="wh-shifts" className="font-semibold">Shifts ({shifts.length})</h2>
          <ul aria-label="Shifts" className="max-h-80 space-y-1 overflow-auto text-sm">
            {[...shifts].sort((a, b) => (a.date < b.date ? 1 : -1)).map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2">
                <span>{s.date} · {s.hours} h{s.employer && ` · ${s.employer}`}{s.outsideCanada && " · outside Canada"}</span>
                <Button variant="ghost" aria-label={`Remove shift on ${s.date}`} onClick={() => edit(p => ({ ...p, shifts: p.shifts.filter(x => x.id !== s.id) }))}>×</Button>
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <Button onClick={() => downloadFile("work-hours.csv", shiftsToCsv(shifts), "text/csv;charset=utf-8")}>Download CSV</Button>
            <Button variant="ghost" onClick={() => { if (window.confirm("Delete every shift?")) edit(p => ({ ...p, shifts: [] })); }}>Delete all shifts</Button>
          </div>
        </section>
      )}
      <Disclaimer />
    </div>
  );
}
