import type { RecorderState } from "./useRecorder";
import { useEffect, useState } from "react";
import { formatTime, microphones } from "../audio/browser";

export function LevelMeter({ level, label = "Input level" }: { level: number; label?: string }) {
  const pct = Math.min(100, Math.round(Math.sqrt(level) * 100));
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs text-muted-foreground"><span>{label}</span>{level > 0.98 && <span className="font-medium text-destructive">Too loud: move back a little</span>}</div>
      <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="h-2 overflow-hidden rounded-full bg-muted">
        <div className={`h-full transition-[width] duration-75 ${level > 0.98 ? "bg-destructive" : "bg-primary"}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function MicrophoneStatus({ state, elapsed, level }: { state: RecorderState; elapsed: number; level: number }) {
  if (state === "starting") return <p role="status">Microphone active. Waiting for audio…</p>;
  return <div className="space-y-3"><RecordingBadge elapsed={elapsed} paused={state === "paused"} /><LevelMeter level={level} /></div>;
}

export function RecordingBadge({ elapsed, paused }: { elapsed: number; paused?: boolean }) {
  return (
    <p role="status" className="inline-flex items-center gap-2 rounded-full bg-destructive/10 px-3 py-1 text-sm font-medium text-destructive">
      <span aria-hidden className={`size-2.5 rounded-full bg-destructive ${paused ? "" : "animate-pulse"}`} />
      {paused ? "Paused" : "Recording"} {formatTime(elapsed).replace(/\.\d+$/, "")}
    </p>
  );
}

/** States what will happen before any recording starts. */
export function ConsentNote({ what }: { what: string }) {
  return (
    <p className="rounded-lg border border-primary/30 bg-accent/50 p-3 text-sm">
      Recording starts only when you press <strong>Start recording</strong>, and your browser will ask for permission to use the {what}.
      It stops when you press Stop or close the page. The recording stays on this device and is never uploaded.
    </p>
  );
}

/** Microphone choice; device names appear after the browser has been allowed to use a microphone once. */
export function MicSelect({ id, value, onChange, disabled, refreshKey }: { id: string; value: string; onChange: (v: string) => void; disabled?: boolean; refreshKey?: unknown }) {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  useEffect(() => {
    let live = true;
    void microphones().then((d) => live && setDevices(d)).catch(() => {});
    return () => { live = false; };
  }, [refreshKey]);
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}
      className="w-full rounded-lg border bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-primary">
      <option value="">Default microphone</option>
      {devices.filter((d) => d.deviceId && d.deviceId !== "default").map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Microphone ${i + 1}`}</option>)}
    </select>
  );
}
