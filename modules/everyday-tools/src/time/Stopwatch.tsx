import { beginToolOperation } from "@platform/core";
import { useEffect, useRef, useState } from "react";
import { Button, useToolText } from "@platform/ui";
import { stopwatchText } from "./engine";

/** Timing uses the clock, not a count of ticks, so it stays right in a background tab. */
export default function Stopwatch() {
  const tx = useToolText();
  const run = useRef<ReturnType<typeof beginToolOperation> | null>(null);
  const [before, setBefore] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [laps, setLaps] = useState<number[]>([]);
  const [copied, setCopied] = useState("");
  const running = startedAt !== null;
  const total = before + (running ? Math.max(0, now - startedAt) : 0);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(performance.now()), 50);
    return () => clearInterval(t);
  }, [running]);

  const start = () => { run.current = beginToolOperation(); const t = performance.now(); setNow(t); setStartedAt(t); };
  const stop = () => {
    const measured = before + performance.now() - startedAt!;
    setBefore(measured);
    setStartedAt(null);
    if (Number.isFinite(measured) && measured - before >= 10) run.current?.success();
    run.current = null;
  };
  const lap = () => { setLaps([...laps, before + performance.now() - startedAt!]); setCopied(""); };
  const rows = laps.map((t, i) => [String(i + 1), stopwatchText(t - (laps[i - 1] ?? 0)), stopwatchText(t)]);
  const copy = async () => {
    try { await navigator.clipboard.writeText([[tx("Lap"), tx("Lap time"), tx("Total")], ...rows].map(r => r.join("\t")).join("\n")); setCopied(tx("Copied")); }
    catch { setCopied(tx("Your browser blocked copying. Select the text and copy it yourself.")); }
  };

  return (
    <div className="space-y-4">
      <section aria-label={tx("Stopwatch")} className="space-y-4 rounded-2xl border bg-card p-4 text-center">
        <p role="timer" aria-live="off" className="font-display text-5xl font-semibold tabular-nums sm:text-6xl" dir="ltr">{stopwatchText(total)}</p>
        <div className="flex flex-wrap justify-center gap-2">
          {running ? <Button variant="primary" onClick={stop}>{tx("Stop")}</Button> : <Button variant="primary" onClick={start}>{total ? tx("Resume") : tx("Start")}</Button>}
          <Button onClick={lap} disabled={!running}>{tx("Lap")}</Button>
          <Button variant="ghost" onClick={() => { run.current = null; setStartedAt(null); setBefore(0); setLaps([]); setCopied(""); }} disabled={!total}>{tx("Reset")}</Button>
        </div>
      </section>
      {rows.length > 0 && (
        <section aria-label={tx("Laps")} className="space-y-3 rounded-2xl border bg-card p-4">
          <table className="w-full text-start text-sm tabular-nums">
            <thead><tr>{["Lap", "Lap time", "Total"].map(h => <th key={h} scope="col" className="py-1 text-start font-medium">{tx(h)}</th>)}</tr></thead>
            <tbody>{[...rows].reverse().map(r => <tr key={r[0]} className="border-t">{r.map((c, i) => <td key={i} className="py-1">{c}</td>)}</tr>)}</tbody>
          </table>
          <Button onClick={copy}>{tx("Copy")}</Button>
          <p role="status" className="text-sm text-muted-foreground">{copied}</p>
        </section>
      )}
    </div>
  );
}
