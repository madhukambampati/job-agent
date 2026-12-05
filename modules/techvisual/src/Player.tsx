import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@platform/ui";

/** Step-by-step player for a visualisation: play/pause, previous/next, speed and zoom. Starts paused. */
export function Player({ steps, render, label }: { steps: { caption: string }[]; render: (i: number) => ReactNode; label: string }) {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [zoom, setZoom] = useState(1);
  const last = steps.length - 1;
  useEffect(() => { setI((x) => Math.min(x, Math.max(0, last))); }, [last]);
  useEffect(() => {
    if (!playing) return;
    if (i >= last) { setPlaying(false); return; }
    const t = setTimeout(() => setI((x) => Math.min(last, x + 1)), 2400 / speed);
    return () => clearTimeout(t);
  }, [playing, i, last, speed]);
  return (
    <section aria-label={label} className="space-y-3 rounded-2xl border bg-card p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-amber-700 dark:text-amber-400">Simulation: a simplified teaching model running in your browser</p>
      <div className="overflow-auto rounded-xl border bg-background" tabIndex={0} aria-label="Diagram (scrolls when zoomed)">
        <div style={{ transform: `scale(${zoom})`, transformOrigin: "top left", width: `${100 / zoom}%` }}>{render(i)}</div>
      </div>
      <p aria-live="polite" className="min-h-12 text-sm"><span className="font-medium">Step {Math.min(i + 1, steps.length)} of {steps.length}:</span> {steps[i]?.caption}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => { setPlaying(false); setI(0); }} disabled={i === 0}>Restart</Button>
        <Button onClick={() => { setPlaying(false); setI((x) => Math.max(0, x - 1)); }} disabled={i === 0}>Previous step</Button>
        <Button variant="primary" onClick={() => { if (i >= last) setI(0); setPlaying(!playing); }}>{playing ? "Pause" : "Play"}</Button>
        <Button onClick={() => { setPlaying(false); setI((x) => Math.min(last, x + 1)); }} disabled={i >= last}>Next step</Button>
        <label className="text-xs font-medium text-muted-foreground">Speed{" "}
          <select className="rounded border bg-background px-2 py-1 text-sm" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
            {[0.5, 1, 2].map((s) => <option key={s} value={s}>{s}×</option>)}
          </select>
        </label>
        <label className="text-xs font-medium text-muted-foreground">Zoom{" "}
          <select className="rounded border bg-background px-2 py-1 text-sm" value={zoom} onChange={(e) => setZoom(Number(e.target.value))}>
            {[0.75, 1, 1.25, 1.5].map((z) => <option key={z} value={z}>{Math.round(z * 100)}%</option>)}
          </select>
        </label>
      </div>
    </section>
  );
}
