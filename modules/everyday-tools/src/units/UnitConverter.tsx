import { useState } from "react";
import { useSettledOperation, Button, Field, inputClass, useToolLocale, useToolText } from "@platform/ui";
import { LocaleNumberField } from "@platform/ui/locale-number";
import { parseCanonicalNumber } from "@platform/i18n/numbers";
import { convert, display, QUANTITIES } from "./engine";

/** Converts length, weight, temperature, volume, area, speed, data and time with exact factors. */
export default function UnitConverter() {
  const [qid, setQid] = useState("length");
  const q = QUANTITIES.find((x) => x.id === qid)!;
  const [from, setFrom] = useState("cm");
  const [to, setTo] = useState("in");
  const [value, setValue] = useState("1");
  const pick = (id: string) => { const nq = QUANTITIES.find((x) => x.id === id)!; setQid(id); setFrom(nq.units[0].id); setTo(nq.units[1].id); };
  const { locale } = useToolLocale();
  const tx = useToolText();
  const v = parseCanonicalNumber(value);
  const error = !value.trim() ? tx("Enter a number.") : v === null ? tx("Enter a number, for example 1200 or 12.5.") : undefined;
  const belowZero = qid === "temperature" && v !== null && v < (from === "k" ? 0 : from === "f" ? -459.67 : -273.15);
  const result = v !== null && q.units.some((u) => u.id === from) && q.units.some((u) => u.id === to) ? convert(q, from, to, v) : null;
  const operation = useSettledOperation(!belowZero && from !== to && Number.isFinite(result) ? "success" : null);
  return (
    <div className="space-y-4">
      <section aria-label="Conversion" onChangeCapture={() => operation.change()} className="space-y-3 rounded-2xl border bg-card p-4">
        <label className="block max-w-xs text-xs font-medium text-muted-foreground">Measure
          <select className={inputClass} value={qid} onChange={(e) => pick(e.target.value)}>{QUANTITIES.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        </label>
        <div className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto_1fr]">
          <LocaleNumberField label="Value" value={value} onChange={setValue} error={error} />
          <Field label="From">{(p) => <select {...p} className={inputClass} value={from} onChange={(e) => setFrom(e.target.value)}>{q.units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>}</Field>
          <Button onClick={() => { operation.change(); setFrom(to); setTo(from); }} aria-label="Swap units">⇄</Button>
          <Field label="To">{(p) => <select {...p} className={inputClass} value={to} onChange={(e) => setTo(e.target.value)}>{q.units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>}</Field>
        </div>
        <p className="text-2xl font-semibold" aria-live="polite">{result === null || v === null ? "—" : `${display(v, locale)} ${q.units.find((u) => u.id === from)!.name} = ${display(result, locale)} ${q.units.find((u) => u.id === to)!.name}`}</p>
        {belowZero && <p role="status" className="text-sm text-amber-700 dark:text-amber-400">This temperature is below absolute zero (0 K). The conversion shows the arithmetic only.</p>}
      </section>
      {v !== null && (
        <section aria-labelledby="all" className="rounded-2xl border bg-card p-4">
          <h2 id="all" className="font-semibold">{display(v, locale)} {q.units.find((u) => u.id === from)!.name} in every unit</h2>
          <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">{q.units.filter((u) => u.id !== from).map((u) => <li key={u.id} className="flex justify-between gap-2 border-t pt-1"><span>{u.name}</span><span className="tabular-nums">{display(convert(q, from, u.id, v), locale)}</span></li>)}</ul>
        </section>
      )}
      <p className="text-xs text-muted-foreground">Uses exact definitions: 1 inch = 2.54 cm, 1 pound = 0.45359237 kg, US gallon = 3.785411784 L, imperial gallon = 4.54609 L. Results are shown to 10 significant digits.</p>
    </div>
  );
}
