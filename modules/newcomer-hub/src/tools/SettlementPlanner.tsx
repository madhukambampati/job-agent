import { useEffect, useRef } from "react";
import { beginToolOperation } from "@platform/core";
import { useOfflineEditor, useRememberedFields } from "@platform/ui";
import { checklistStorage } from "../checklist-storage";
import { resourceById } from "../directory";
import { progress, STAGES, visibleTasks, type Stage } from "../engine";
import { card, Disclaimer, SourceLink } from "../components";

/** A first-month checklist for newcomers to Canada. Ticks are kept only if you ask. */
export default function SettlementPlanner() {
  const { data: { student, done }, remember, setRemember, edit, warning } = useRememberedFields({
    records: checklistStorage(),
    flag: "newcomer.plan.remember",
    keys: { student: "newcomer.plan.student", done: "newcomer.plan.done" },
    initial: { student: false, done: {} as Record<string, boolean> },
  });
  useOfflineEditor();

  const tasks = visibleTasks(student);
  const p = progress(done, tasks);
  const finishing = useRef<ReturnType<typeof beginToolOperation> | null>(null);
  useEffect(() => {
    if (p.total > 0 && p.done === p.total) finishing.current?.success();
    finishing.current = null;
  }, [done, p.done, p.total]);
  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-2xl border bg-card p-4 text-sm">
        <label className="flex items-start gap-2">
          <input type="checkbox" className="mt-0.5 accent-[var(--primary)]" checked={student} onChange={({ target: { checked } }) => edit(p => ({ ...p, student: checked }))} />
          <span>I'm an international student <span className="block text-xs text-muted-foreground">Adds the steps about work-hour rules.</span></span>
        </label>
        <label className="flex items-start gap-2">
          <input type="checkbox" className="mt-0.5 accent-[var(--primary)]" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          <span>Remember my progress on this device <span className="block text-xs text-muted-foreground">Off by default. Turning it off deletes the saved copy.</span></span>
        </label>
      </div>
      {warning && <p role="alert">{warning}</p>}
      <p className="text-sm font-medium" aria-live="polite">{p.done} of {p.total} done</p>
      <progress className="h-2 w-full" max={p.total} value={p.done} aria-label="Checklist progress" />
      {(Object.keys(STAGES) as Stage[]).map((s) => (
        <section key={s} aria-labelledby={`st-${s}`} className={card}>
          <h2 id={`st-${s}`} className="font-semibold">{STAGES[s]} <span className="text-sm font-normal text-muted-foreground">({p.byStage[s].done}/{p.byStage[s].total})</span></h2>
          <ul className="space-y-3">
            {tasks.filter((t) => t.stage === s).map((t) => {
              const r = t.source ? resourceById(t.source) : undefined;
              return (
                <li key={t.id} className="flex items-start gap-2 text-sm">
                  <input id={`t-${t.id}`} type="checkbox" className="mt-1 accent-[var(--primary)]" checked={!!done[t.id]} onChange={({ target: { checked } }) => {
                    finishing.current = checked && p.done + 1 === p.total ? beginToolOperation() : null;
                    edit(p => ({ ...p, done: { ...p.done, [t.id]: checked } }));
                  }} />
                  <div className="space-y-1">
                    <label htmlFor={`t-${t.id}`} className={done[t.id] ? "font-medium line-through" : "font-medium"}>{t.title}</label>
                    <p className="text-muted-foreground">{t.detail}</p>
                    {r && <SourceLink r={r} />}
                    {t.link && <a className="text-xs font-medium text-primary underline" href={t.link.href}>{t.link.label}</a>}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <Disclaimer />
    </div>
  );
}
