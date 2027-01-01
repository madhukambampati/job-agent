import { beginToolOperation } from "@platform/core";
import { useEffect, useRef, useState } from "react";
import { Button, Field, inputClass, useToolText } from "@platform/ui";
import { audioContext } from "./browser";
import { tapTempo } from "./tones";

export default function Metronome() {
  const tx = useToolText();
  const [bpm, setBpm] = useState(100), [beats, setBeats] = useState(4), [playing, setPlaying] = useState(false), [shown, setShown] = useState(-1), [error, setError] = useState("");
  const now = useRef({ bpm, beats }), taps = useRef<number[]>([]);
  useEffect(() => { now.current = { bpm, beats }; }, [bpm, beats]);
  useEffect(() => {
    if (!playing) return;
    const operation = beginToolOperation();
    let live = true;
    const ctx = audioContext(), timers = new Set<ReturnType<typeof setTimeout>>(), nodes = new Set<OscillatorNode>(); let next = ctx.currentTime + 0.1, beat = 0;
    // Clicks are placed on the audio clock a little ahead, so a busy page doesn't make them uneven.
    const plan = () => { while (next < ctx.currentTime + 0.25) {
      const o = ctx.createOscillator(), g = ctx.createGain(), at = next, k = beat % now.current.beats;
      o.frequency.value = k ? 900 : 1400; g.gain.setValueAtTime(0.4, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.05); o.connect(g).connect(ctx.destination); o.start(at); o.stop(at + 0.06); nodes.add(o);
      // Observe the end of the first scheduled sound, never a stopped node.
      const first = beat === 0;
      o.onended = () => {
        nodes.delete(o); g.disconnect();
        if (live && first && ctx.state === "running") operation.success();
      };
      const t = setTimeout(() => { timers.delete(t); setShown(k); }, Math.max(0, (at - ctx.currentTime) * 1000)); timers.add(t);
      next += 60 / now.current.bpm; beat++;
    } };
    void ctx.resume().catch(() => { if (live) operation.failure(); setError("Sound could not start in this browser."); }); plan(); const loop = setInterval(plan, 60);
    return () => { live = false; clearInterval(loop); timers.forEach(clearTimeout); nodes.forEach(o => { try { o.stop(); } catch { /* already ended */ } }); setShown(-1); };
  }, [playing]);
  const set = (v: number) => setBpm(Math.min(240, Math.max(30, v)));
  return <div className="space-y-5 rounded-2xl border bg-card p-4">
    <p className="text-center text-6xl font-bold tabular-nums"><output aria-label={tx("Beats a minute")}>{bpm}</output><span className="ms-2 text-base font-medium text-muted-foreground">BPM</span></p>
    <div aria-hidden className="flex justify-center gap-2">{Array.from({ length: beats }, (_, i) => <span key={i} className={`size-5 rounded-full border ${shown === i ? "bg-primary" : "bg-muted"}`} />)}</div>
    <Field label={tx("Speed")}>{p => <input {...p} type="range" min={30} max={240} value={bpm} onChange={e => set(Number(e.target.value))} className="w-full accent-[var(--primary)]" />}</Field>
    <div className="flex flex-wrap items-end gap-2">
      <Button variant="primary" aria-pressed={playing} onClick={() => setPlaying(!playing)}>{playing ? tx("Stop") : tx("Start")}</Button>
      <Button onClick={() => set(bpm - 1)}>{tx("Slower")}</Button><Button onClick={() => set(bpm + 1)}>{tx("Faster")}</Button>
      <Button onClick={() => { taps.current.push(performance.now()); const t = tapTempo(taps.current); if (t) setBpm(t); }}>{tx("Tap the beat")}</Button>
      <Field label={tx("Beats in a bar")}>{p => <select {...p} className={inputClass} value={beats} onChange={e => setBeats(Number(e.target.value))}>{[1, 2, 3, 4, 5, 6, 7, 8].map(n => <option key={n}>{n}</option>)}</select>}</Field>
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{tx(error)}</p>}
  </div>;
}
