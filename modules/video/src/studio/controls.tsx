import { useEffect, useId, useState, type ReactNode } from "react";

export const selectClass = "w-full rounded-lg border bg-background px-2 py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-primary";

export function NumberField({ label, value, onCommit, min, max, step = 0.1, suffix, className = "w-24" }: {
  label: string; value: number; onCommit: (v: number) => void; min?: number; max?: number; step?: number; suffix?: string; className?: string;
}) {
  const id = useId();
  const fmt = (v: number) => (Number.isFinite(v) ? String(+v.toFixed(2)) : "");
  const [text, setText] = useState(fmt(value));
  useEffect(() => setText(fmt(value)), [value]);
  const commit = () => {
    const v = Number(text);
    if (text.trim() === "" || !Number.isFinite(v)) { setText(fmt(value)); return; }
    const c = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v));
    if (c !== value) onCommit(c);
    setText(fmt(c));
  };
  return (
    <div className={`space-y-1 ${className}`}>
      <label htmlFor={id} className="block text-xs text-muted-foreground">{label}{suffix ? ` (${suffix})` : ""}</label>
      <input id={id} type="number" inputMode="decimal" min={min} max={max} step={step} value={text} onChange={(e) => setText(e.target.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter") commit(); }} className="w-full rounded-lg border bg-background px-2 py-1.5 text-sm" />
    </div>
  );
}

export function Slider({ label, value, min, max, step, onChange, format }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; format?: (v: number) => string }) {
  const id = useId();
  const text = format ? format(value) : String(+value.toFixed(2));
  return (
    <div className="space-y-0.5">
      <div className="flex justify-between text-xs"><label htmlFor={id} className="text-muted-foreground">{label}</label><span className="tabular-nums">{text}</span></div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-valuetext={text} className="w-full" />
    </div>
  );
}

export function Section({ title, children, open = false }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group rounded-lg border bg-background/50">
      <summary className="cursor-pointer select-none px-3 py-2 text-sm font-semibold">{title}</summary>
      <div className="space-y-3 border-t px-3 py-3">{children}</div>
    </details>
  );
}

export function Labeled({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return <div className="space-y-1"><label htmlFor={id} className="block text-xs text-muted-foreground">{label}</label>{children(id)}</div>;
}
