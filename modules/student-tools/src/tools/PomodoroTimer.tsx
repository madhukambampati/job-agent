import { beginToolOperation } from "@platform/core";
import { useEffect, useRef, useState } from "react";
import { Button, NumberField, validNumber } from "@platform/ui";
import { clock, nextPhase, type Phase } from "../engine";
import { card, grid } from "../ui";

const NAME: Record<Phase, string> = { focus: "Focus", short: "Short break", long: "Long break" };

function beep() {
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.2, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.6);
    o.onended = () => void ctx.close();
  } catch { /* no audio */ }
}

/** A focus timer: work sessions with short and long breaks. Timing uses the clock, so it stays right in background tabs. */
export default function PomodoroTimer() {
  const [mins, setMins] = useState({ focus: "25", short: "5", long: "15" });
  const [every, setEvery] = useState("4");
  const [sound, setSound] = useState(true);
  const [phase, setPhase] = useState<Phase>("focus");
  // Count only a manually started focus interval that reaches its deadline.
  // Automatic cycles, skipped intervals, breaks and pause/resume add no events.
  const focusRun = useRef<ReturnType<typeof beginToolOperation> | null>(null);
  const [done, setDone] = useState(0);
  const [endAt, setEndAt] = useState<number | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [announce, setAnnounce] = useState("");
  const duration = (p: Phase) => {
    const minutes = validNumber(mins[p], { min: 0.1, max: 600 });
    return minutes === null ? null : minutes * 60_000;
  };
  const interval = validNumber(every, { min: 1, max: 12, integer: true });
  const valid = interval !== null && duration("focus") !== null && duration("short") !== null && duration("long") !== null;
  function countdown(ms: number) {
    const startTime = Date.now();
    setNow(startTime);
    setEndAt(startTime + ms);
  }
  const remaining = endAt !== null ? endAt - now : left ?? duration(phase) ?? 0;

  useEffect(() => {
    if (endAt === null) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [endAt]);

  useEffect(() => {
    if (endAt === null || now < endAt) return;
    if (phase === "focus") focusRun.current?.success();
    focusRun.current = null;
    const completed = phase === "focus" ? done + 1 : done;
    if (sound) beep();
    if (!valid) {
      setEndAt(null);
      setLeft(null);
      setAnnounce("Session finished. Correct the settings before starting another session.");
      return;
    }
    const nxt = nextPhase(phase, completed, interval);
    setDone(completed);
    setPhase(nxt);
    setAnnounce(`${NAME[phase]} finished. ${NAME[nxt]} started.`);
    countdown(duration(nxt)!);
  }, [now, endAt]); // eslint-disable-line react-hooks/exhaustive-deps

  // While running, the tab shows the countdown before the page's own title; paused, reset or left,
  // the page's title comes back exactly (QA audit: it used to stay stale after a reset).
  const pageTitle = useRef<string | null>(null);
  useEffect(() => {
    if (endAt !== null) {
      pageTitle.current ??= document.title;
      document.title = `${clock(remaining)} · ${NAME[phase]} · ${pageTitle.current}`;
    } else if (pageTitle.current !== null) {
      document.title = pageTitle.current;
      pageTitle.current = null;
    }
  }, [remaining, phase, endAt]);
  useEffect(() => () => { if (pageTitle.current !== null) document.title = pageTitle.current; }, []);

  const start = () => {
    if (!valid) return;
    if (phase === "focus" && left === null) focusRun.current = beginToolOperation();
    countdown(left ?? duration(phase)!);
    setLeft(null);
  };
  const pause = () => { setLeft(Math.max(0, (endAt ?? 0) - Date.now())); setEndAt(null); };
  const reset = () => { focusRun.current = null; setEndAt(null); setLeft(null); setPhase("focus"); setDone(0); setAnnounce(""); };
  const skip = () => { if (!valid) return; focusRun.current = null; const completed = phase === "focus" ? done + 1 : done; const n = nextPhase(phase, completed, interval); setDone(completed); setPhase(n); setLeft(null); if (endAt !== null) countdown(duration(n)!); };

  return (
    <div className="space-y-4">
      <section aria-label="Timer" className={`${card} text-center`}>
        <p className="text-sm font-medium text-muted-foreground">{NAME[phase]} · {done} focus session{done === 1 ? "" : "s"} done</p>
        <p className="font-display text-6xl font-semibold tabular-nums" role="timer" aria-label={`${NAME[phase]}, ${clock(remaining)} left`}>{clock(remaining)}</p>
        <div className="flex flex-wrap justify-center gap-2">
          {endAt === null ? <Button variant="primary" disabled={!valid} onClick={start}>{left !== null ? "Resume" : "Start"}</Button> : <Button variant="primary" onClick={pause}>Pause</Button>}
          <Button disabled={!valid} onClick={skip}>Skip to next</Button>
          <Button variant="ghost" onClick={reset}>Reset</Button>
        </div>
        {!valid && <p role="alert" className="text-sm text-destructive">Enter 0.1 to 600 minutes for each session and a whole number from 1 to 12 for the long break interval.</p>}
        <p className="sr-only" aria-live="assertive">{announce}</p>
      </section>
      <section aria-labelledby="settings" className={card}>
        <h2 id="settings" className="font-semibold">Settings</h2>
        <div className={grid}>
          {(["focus", "short", "long"] as Phase[]).map((p) => <NumberField key={p} label={`${NAME[p]} (minutes)`} value={mins[p]} onChange={(v) => setMins({ ...mins, [p]: v })} min={0.1} max={600} />)}
        </div>
        <NumberField label="Long break after this many focus sessions" value={every} onChange={setEvery} min={1} max={12} integer className="max-w-xs" />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[var(--primary)]" checked={sound} onChange={(e) => setSound(e.target.checked)} />Play a sound when a session ends</label>
        <p className="text-xs text-muted-foreground">Changes apply from the next session. The page title shows the time left, so you can see it from another tab.</p>
      </section>
    </div>
  );
}
