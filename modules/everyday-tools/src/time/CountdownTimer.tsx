import { beginToolOperation } from "@platform/core";
import { useEffect, useRef, useState } from "react";
import { Button, NumberField, useToolText, validNumber } from "@platform/ui";
import { timerText, untilParts } from "./engine";

const box = "space-y-4 rounded-2xl border bg-card p-4";
const pad = (n: number) => String(n).padStart(2, "0");
/** Tomorrow at 9 in the visitor's own time, in the form a date-time field wants. */
const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T09:00`; };

export default function CountdownTimer() {
  const tx = useToolText();
  const [mode, setMode] = useState<"timer" | "date">("timer");
  const [now, setNow] = useState(Date.now());
  const [len, setLen] = useState({ h: "0", m: "5", s: "0" });
  const [endAt, setEndAt] = useState<number | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const [rang, setRang] = useState(false);
  const [event, setEvent] = useState("");
  const [when, setWhen] = useState(tomorrow);
  const operation = useRef<ReturnType<typeof beginToolOperation> | null>(null);
  const audio = useRef<AudioContext | null>(null);

  const parts = [validNumber(len.h, { min: 0, max: 99, integer: true }), validNumber(len.m, { min: 0, max: 59, integer: true }), validNumber(len.s, { min: 0, max: 59, integer: true })];
  const length = parts.some(p => p === null) ? null : (parts[0]! * 3600 + parts[1]! * 60 + parts[2]!) * 1000;
  const remaining = endAt !== null ? endAt - now : left ?? length ?? 0;
  const target = new Date(when).getTime();
  const ticking = endAt !== null || mode === "date";

  useEffect(() => {
    if (!ticking) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [ticking]);
  useEffect(() => {
    if (endAt === null || now < endAt) return;
    setEndAt(null); setLeft(0); setRang(true);
    operation.current?.success();
    operation.current = null;
    const ctx = audio.current;
    if (!ctx) return;
    for (let i = 0; i < 8; i++) {
      const at = ctx.currentTime + i * 0.45, o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = i % 2 ? 660 : 880;
      g.gain.setValueAtTime(0.25, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.4);
      o.connect(g).connect(ctx.destination); o.start(at); o.stop(at + 0.4);
    }
  }, [now, endAt]);
  useEffect(() => () => { void audio.current?.close(); }, []);

  const start = () => {
    // Sound is only allowed after a press, so the audio is made ready here.
    try { audio.current ??= new AudioContext(); void audio.current.resume(); } catch { /* no audio */ }
    if (!left && length) operation.current = beginToolOperation();
    const t = Date.now(); setRang(false); setNow(t); setEndAt(t + (left || length!)); setLeft(null);
  };
  const reset = () => { operation.current = null; setEndAt(null); setLeft(null); setRang(false); };

  return (
    <div className="space-y-4">
      <div role="group" aria-label={tx("Count down to")} className="flex flex-wrap gap-2">
        <Button aria-pressed={mode === "timer"} variant={mode === "timer" ? "primary" : "secondary"} onClick={() => setMode("timer")}>{tx("Timer")}</Button>
        <Button aria-pressed={mode === "date"} variant={mode === "date" ? "primary" : "secondary"} onClick={() => { reset(); setMode("date"); }}>{tx("Date")}</Button>
      </div>
      {mode === "timer" ? (
        <section aria-label={tx("Timer")} className={box}>
          <p role="timer" aria-live="off" dir="ltr" className="text-center font-display text-6xl font-semibold tabular-nums">{timerText(remaining)}</p>
          <p role="alert" className="text-center font-medium">{rang ? tx("Time is up") : ""}</p>
          <div className="flex flex-wrap justify-center gap-2">
            {endAt === null ? <Button variant="primary" onClick={start} disabled={!length && !left}>{left ? tx("Resume") : tx("Start")}</Button>
              : <Button variant="primary" onClick={() => { setLeft(Math.max(1, endAt - Date.now())); setEndAt(null); }}>{tx("Pause")}</Button>}
            <Button variant="ghost" onClick={reset}>{tx("Reset")}</Button>
          </div>
          <div className="grid grid-cols-3 gap-3">
            {([["h", "Hours", 99], ["m", "Minutes", 59], ["s", "Seconds", 59]] as const).map(([k, label, max]) =>
              <NumberField key={k} label={tx(label)} value={len[k]} min={0} max={max} integer onChange={v => { reset(); setLen({ ...len, [k]: v }); }} />)}
          </div>
        </section>
      ) : (
        <section aria-label={tx("Date")} className={box}>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm font-medium"><span>{tx("Event name")}</span><input className="field w-full" value={event} maxLength={80} onChange={e => setEvent(e.target.value)} /></label>
            <label className="space-y-1 text-sm font-medium"><span>{tx("Date and time")}</span><input type="datetime-local" className="field w-full" value={when} onChange={e => setWhen(e.target.value)} /></label>
          </div>
          {event && <h2 className="break-words text-center text-xl font-semibold">{event}</h2>}
          {Number.isNaN(target) ? <p role="status">{tx("Choose a date and time.")}</p> : target <= now ? <p role="status" className="text-center font-medium">{tx("This date has passed.")}</p> : (
            <dl className="grid grid-cols-4 gap-2 text-center">
              {untilParts(target - now).map((v, i) => <div key={i} className="flex flex-col-reverse rounded-xl border p-2"><dt className="text-xs text-muted-foreground">{tx(["Days", "Hours", "Minutes", "Seconds"][i]!)}</dt><dd className="font-display text-2xl font-semibold tabular-nums sm:text-4xl">{v}</dd></div>)}
            </dl>
          )}
        </section>
      )}
    </div>
  );
}
