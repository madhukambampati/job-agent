import { useEffect, useRef, useState } from "react";
import { Button, useToolText } from "@platform/ui";

export function Prompter({ text, edit }: {text: string; edit: () => void}) {
  const tx = useToolText();
  const stage = useRef<HTMLDivElement>(null), panel = useRef<HTMLDivElement>(null);
  const [speed, setSpeed] = useState(46), [size, setSize] = useState(42);
  const [mirror, setMirror] = useState(false), [playing, play] = useState(false);
  const [full, setFull] = useState(false), [error, fail] = useState(false);
  useEffect(() => {
    const stop = () => { if (document.hidden) play(false); };
    const changed = () => setFull(document.fullscreenElement === panel.current);
    document.addEventListener("fullscreenchange", changed);
    document.addEventListener("visibilitychange", stop);
    return () => {
      document.removeEventListener("fullscreenchange", changed);
      document.removeEventListener("visibilitychange", stop);
    };
  }, []);
  useEffect(() => {
    const el = stage.current;
    if (!playing || !el) return;
    let frame = 0, prev = performance.now(), carry = 0;
    const tick = (now: number) => {
      carry += Math.min(100, now - prev) * speed / 1000;
      prev = now;
      const step = Math.floor(carry);
      if (step > 0) { el.scrollTop += step; carry -= step; }
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 1) play(false);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [speed, playing]);
  const reset = () => { play(false); if (stage.current) stage.current.scrollTop = 0; };
  const toggle = () => {
    const el = stage.current;
    if (!text.trim() || !el) return;
    if (!playing && el.scrollTop + el.clientHeight >= el.scrollHeight - 1) el.scrollTop = 0;
    play(v => !v);
  };
  async function fullscreen() {
    fail(false);
    try {
      if (full) await document.exitFullscreen();
      else await panel.current!.requestFullscreen();
    } catch { fail(true); }
  }
  return <div ref={panel} className="flex min-w-0 flex-col gap-3 overflow-auto rounded-2xl bg-card p-3 text-card-foreground fullscreen:h-full">
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="primary" onClick={toggle} disabled={!text.trim()}>{playing ? tx("Pause") : tx("Play")}</Button>
      <Button onClick={reset}>{tx("Restart")}</Button>
      {!full && <Button onClick={edit}>{tx("Edit script")}</Button>}
      {document.fullscreenEnabled && <Button onClick={() => void fullscreen()}>{full ? tx("Exit fullscreen") : tx("Fullscreen")}</Button>}
      <label className="inline-flex min-h-11 items-center gap-2"><input type="checkbox" checked={mirror} onChange={e => setMirror(e.target.checked)} />{tx("Mirror")}</label>
    </div>
    {error && <p role="alert">{tx("Fullscreen is unavailable. You can keep reading here.")}</p>}
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm">{tx("Speed")} · {speed} px/s<input type="range" className="block min-h-9 w-full" min={8} max={160} value={speed} onChange={e => setSpeed(+e.target.value)} /></label>
      <label className="text-sm">{tx("Text size")} · {size} px<input type="range" className="block min-h-9 w-full" min={20} max={96} value={size} onChange={e => setSize(+e.target.value)} /></label>
    </div>
    <p className="text-sm text-muted-foreground">{tx("Focus the script. Space plays or pauses, Home restarts, and the arrow keys scroll.")}</p>
    <div ref={stage} role="region" aria-label={tx("Reading view")} tabIndex={0} className={`min-h-52 overflow-y-auto rounded-xl bg-[#0B1526] px-4 text-center text-[#F1F5F9] sm:px-8 ${full ? "flex-1" : "h-[50dvh]"}`}
      onKeyDown={e => {
        if (e.code === "Space" || e.key === "Home") { e.preventDefault(); if (e.key === "Home") reset(); else if (!e.repeat) toggle(); }
        if (["ArrowUp","ArrowDown","PageUp","PageDown","End"].includes(e.key)) play(false);
      }} onWheel={() => play(false)} onTouchStart={() => play(false)}>
      <div dir="auto" className="whitespace-pre-wrap py-[22dvh] font-medium leading-relaxed [overflow-wrap:anywhere]" style={{ fontSize: size, transform: mirror ? "scaleX(-1)" : undefined }}>
        {text || tx("Write a script first.")}
      </div>
    </div>
  </div>;
}
