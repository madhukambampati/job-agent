import { beginToolOperation } from "@platform/core";
import { useEffect, useState } from "react";
import { Button, NumberField, validNumber } from "@platform/ui";
import { alphabetSize, entropyBits, generate, strengthLabel, type SetName } from "./engine";

const LABELS: Record<SetName, string> = { lower: "Lower case (a–z)", upper: "Upper case (A–Z)", digits: "Numbers (0–9)", symbols: "Symbols (!@#…)" };

/** Random passwords from the browser's cryptographic generator. Never stored or sent. */
export default function PasswordGenerator() {
  const [length, setLength] = useState("16");
  const [sets, setSets] = useState<SetName[]>(["lower", "upper", "digits", "symbols"]);
  const [avoid, setAvoid] = useState(false);
  const [count, setCount] = useState("1");
  const [list, setList] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const len = validNumber(length, { min: Math.max(1, sets.length), max: 256, integer: true });
  const n = validNumber(count, { min: 1, max: 50, integer: true });
  const invalidate = () => { setList([]); setMsg(""); };
  const make = (explicit = false) => {
    if (len === null || n === null || !sets.length) return;
    const operation = explicit ? beginToolOperation() : undefined;
    const batch = Array.from({ length: n }, () => generate({ length: len, sets, avoidAmbiguous: avoid }));
    setList(batch);
    setMsg("");
    if (operation && batch.length === n && batch.every(item => item.length === len)) operation.success();
  };
  useEffect(make, []); // eslint-disable-line react-hooks/exhaustive-deps
  const bits = len !== null && sets.length ? entropyBits(len, alphabetSize({ sets, avoidAmbiguous: avoid })) : 0;
  const copy = async (p: string) => { try { await navigator.clipboard.writeText(p); setMsg("Copied."); } catch { setMsg("Copying was blocked; select the password and copy it."); } };
  return (
    <div className="space-y-4">
      <section aria-label="Options" className="space-y-3 rounded-2xl border bg-card p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <NumberField label="Length" value={length} onChange={value => { invalidate(); setLength(value); }} min={Math.max(1, sets.length)} max={256} integer />
          <NumberField label="How many" value={count} onChange={value => { invalidate(); setCount(value); }} min={1} max={50} integer />
        </div>
        <fieldset className="grid gap-1 sm:grid-cols-2"><legend className="mb-1 text-xs font-medium text-muted-foreground">Include</legend>
          {(Object.keys(LABELS) as SetName[]).map((k) => <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[var(--primary)]" checked={sets.includes(k)} onChange={(e) => { invalidate(); setSets(e.target.checked ? [...sets, k] : sets.filter((x) => x !== k)); }} />{LABELS[k]}</label>)}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[var(--primary)]" checked={avoid} onChange={(e) => { invalidate(); setAvoid(e.target.checked); }} />Avoid look-alikes (I, l, 1, O, 0)</label>
        </fieldset>
        {!sets.length && <p role="alert" className="text-sm text-destructive">Choose at least one kind of character.</p>}
        <p className="text-sm">Strength: <strong>{strengthLabel(bits)}</strong> ({Math.round(bits)} bits of randomness)</p>
        <Button variant="primary" onClick={() => make(true)} disabled={len === null || n === null || !sets.length}>Generate</Button>
      </section>
      {list.length > 0 && (
        <ul aria-label="Generated passwords" className="space-y-2 print:hidden">
          {list.map((p, i) => <li key={i} className="flex items-center gap-2 rounded-xl border bg-card p-3"><code className="flex-1 break-all font-mono text-base">{p}</code><Button onClick={() => void copy(p)} aria-label={`Copy password ${i + 1}`}>Copy</Button></li>)}
        </ul>
      )}
      {list.length > 0 && <Button variant="ghost" onClick={() => { setList([]); setMsg("Cleared from this page. Any clipboard copies remain."); }}>Clear passwords</Button>}
      <p role="status" className="text-sm">{msg}</p>
      <p className="text-xs text-muted-foreground">Made on this device with crypto.getRandomValues; nothing is saved or sent. Use a password manager to store passwords, and a different one for every site.</p>
    </div>
  );
}
