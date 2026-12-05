import { useState } from "react";
import { NumberField, validNumber } from "@platform/ui";
import { applyChange, change, percentOf, reverse, whatPercent } from "./engine";

const card = "space-y-2 rounded-2xl border bg-card p-4";
const show = (n: number | null, suffix = "") => (n === null || !Number.isFinite(n) ? "—" : `${Number(n.toPrecision(12)).toLocaleString(undefined, { maximumFractionDigits: 6 })}${suffix}`);

function Row({ title, a, b, la, lb, result }: { title: string; a: [string, (v: string) => void]; b: [string, (v: string) => void]; la: string; lb: string; result: string }) {
  return (
    <section aria-label={title} className={card}>
      <h2 className="font-semibold">{title}</h2>
      <div className="grid items-end gap-3 sm:grid-cols-3">
        <NumberField label={la} value={a[0]} onChange={a[1]} required={false} />
        <NumberField label={lb} value={b[0]} onChange={b[1]} required={false} />
        <output className="pb-2 text-xl font-semibold tabular-nums" aria-label={`${title} result`}>{result}</output>
      </div>
    </section>
  );
}

/** The common percentage questions, each answered as you type. */
export default function PercentageCalculator() {
  const s = (init: string) => useState(init); // eslint-disable-line react-hooks/rules-of-hooks
  const [p1, x1] = [s("15"), s("200")], [x2, y2] = [s("30"), s("200")], [f3, t3] = [s("80"), s("100")], [x4, p4] = [s("200"), s("-10")], [r5, p5] = [s("110"), s("10")];
  const v = (x: [string, unknown]) => validNumber(x[0]);
  const both = <T,>(a: number | null, b: number | null, fn: (a: number, b: number) => T) => (a === null || b === null ? null : fn(a, b));
  return (
    <div className="space-y-4">
      <Row title="What is X% of Y?" a={p1} b={x1} la="Percent" lb="Of" result={show(both(v(p1), v(x1), percentOf))} />
      <Row title="X is what percent of Y?" a={x2} b={y2} la="Value" lb="Of total" result={show(both(v(x2), v(y2), whatPercent), "%")} />
      <Row title="Percentage change from X to Y" a={f3} b={t3} la="From" lb="To" result={show(both(v(f3), v(t3), change), "%")} />
      <Row title="Increase or decrease X by Y%" a={x4} b={p4} la="Value" lb="Percent (negative to decrease)" result={show(both(v(x4), v(p4), applyChange))} />
      <Row title="Original value before a Y% change" a={r5} b={p5} la="Value after the change" lb="Percent change" result={show(both(v(r5), v(p5), reverse))} />
      <p className="text-xs text-muted-foreground">Percentage change is measured against the starting value. A change from 10% to 12% is 2 percentage points but a 20% increase.</p>
    </div>
  );
}
