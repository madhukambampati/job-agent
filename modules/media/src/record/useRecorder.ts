import { beginToolOperation } from "@platform/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { recorderMime } from "../audio/browser";

export type RecorderState = "idle" | "asking" | "starting" | "recording" | "paused" | "denied" | "unsupported" | "error";

const AUDIO_SLICE_MS = 200;
export const MAX_RECORDING_SECONDS = 60 * 60 * 2; // 2 hours

export function recordingSupported(): boolean {
  return typeof MediaRecorder !== "undefined" && !!globalThis.navigator?.mediaDevices?.getUserMedia;
}

/** Friendly text for getUserMedia / getDisplayMedia failures. */
export function mediaErrorMessage(e: unknown, what: string): string {
  const name = (e as { name?: string })?.name;
  if (name === "NotAllowedError" || name === "SecurityError") return `Permission to use the ${what} was not given. You can allow it from the browser's address bar and try again.`;
  if (name === "NotFoundError" || name === "OverconstrainedError") return `No ${what} was found. Check that one is connected.`;
  if (name === "NotReadableError" || name === "AbortError") return `The ${what} is in use by another app or couldn't be started.`;
  return `The ${what} couldn't be started.`;
}

/**
 * Records a MediaStream that the caller obtained after the user pressed a clearly labelled button.
 * Nothing starts on its own: `start` must be called from a user action. Tracks are stopped as soon as
 * recording stops or the component unmounts, so the browser's recording indicator goes away.
 */
export function useStreamRecorder(kind: "audio" | "video") {
  const [state, setState] = useState<RecorderState>(recordingSupported() ? "idle" : "unsupported");
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState("");
  const [level, setLevel] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef(0);
  const meter = useRef<{ ctx: AudioContext; raf: number } | null>(null);
  const done = useRef<((b: Blob | null, seconds: number) => void) | null>(null);
  const accumulated = useRef(0);
  const since = useRef(0);
  const waitingForAudio = useRef(false);
  const pausedAtStop = useRef(false);

  const mounted = useRef(false);
  // Browsers cannot retract an open permission prompt. Invalidate late responses.
  const request = useRef(0);
  const release = useCallback(() => {
    clearInterval(timer.current);
    if (meter.current) { cancelAnimationFrame(meter.current.raf); void meter.current.ctx.close(); meter.current = null; }
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    rec.current = null;
    chunks.current = [];
    setLevel(0);
  }, []);

  useEffect(() => {
    mounted.current = true;
    const dispose = () => {
      request.current++;
      done.current = null;
      const active = rec.current;
      if (active) {
        active.ondataavailable = null;
        active.onstop = null;
        if (active.state !== "inactive") active.stop();
      }
      release();
    };
    const leave = () => {
      dispose();
      setState(recordingSupported() ? "idle" : "unsupported");
      setElapsed(0);
    };
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      mounted.current = false;
      dispose();
    };
  }, [release]);

  const watchLevel = (s: MediaStream, onSignal: () => void) => {
    if (!s.getAudioTracks().length) return;
    try {
      const ctx = new AudioContext();
      const an = ctx.createAnalyser();
      an.fftSize = 1024;
      ctx.createMediaStreamSource(s).connect(an);
      const buf = new Float32Array(an.fftSize);
      const tick = () => {
        an.getFloatTimeDomainData(buf);
        let p = 0;
        for (const v of buf) p = Math.max(p, Math.abs(v));
        if (meter.current?.ctx !== ctx) return;
        if (p > 0) onSignal();
        setLevel(p);
        meter.current.raf = requestAnimationFrame(tick);
      };
      meter.current = { ctx, raf: requestAnimationFrame(tick) };
    } catch { /* level meter is optional */ }
  };

  /** Starts recording `s`. Resolves with the recording when it stops (or null if it failed). */
  const start = useCallback((s: MediaStream, onStop: (b: Blob | null, seconds: number) => void) => {
    setError("");
    if (!mounted.current || rec.current) { s.getTracks().forEach(track => track.stop()); return false; }
    const operation = beginToolOperation();
    const mime = recorderMime(kind);
    let r: MediaRecorder;
    try {
      r = new MediaRecorder(s, mime ? { mimeType: mime } : undefined);
    } catch {
      s.getTracks().forEach((t) => t.stop());
      operation.failure();
      setState("error"); setError("This browser can't record this kind of media.");
      return;
    }
    stream.current = s; rec.current = r; chunks.current = []; done.current = onStop;
    accumulated.current = 0; since.current = performance.now(); pausedAtStop.current = false; setElapsed(0);
    let failed = false;
    // WebKit can report a running recorder long before the first microphone
    // samples. Keep the recorder live (including its first packet) and Stop
    // available. An encoded packet also works for completely silent input.
    waitingForAudio.current = kind === "audio";
    const audioReady = () => {
      if (!waitingForAudio.current || failed || rec.current !== r || r.state !== "recording") return;
      waitingForAudio.current = false;
      // Credit up to the first packet, excluding time waiting for the device.
      // Only the displayed clock changes. Never pad or trim recorded bytes.
      since.current = Math.max(since.current, performance.now() - AUDIO_SLICE_MS);
      setState("recording");
    };
    r.onerror = () => { failed = true; };
    r.ondataavailable = (e) => {
      if (!e.data.size || rec.current !== r) return;
      chunks.current.push(e.data);
      audioReady();
    };
    r.onstop = () => {
      if (rec.current !== r) return;
      const seconds = accumulated.current + (pausedAtStop.current || waitingForAudio.current ? 0 : (performance.now() - since.current) / 1000);
      const blob = !failed && chunks.current.length ? new Blob(chunks.current, { type: r.mimeType || mime || (kind === "audio" ? "audio/webm" : "video/webm") }) : null;
      release();
      setState(blob ? "idle" : "error");
      if (!blob) setError("No usable recording was saved. Check the input and try again.");
      const finish = done.current;
      done.current = null;
      finish?.(blob, seconds);
      if (blob?.size) operation.success();
      else operation.failure();
    };
    // The user can also end sharing from the browser's own controls.
    s.getTracks().forEach((t) => t.addEventListener("ended", () => { if (r.state !== "inactive") { pausedAtStop.current = r.state === "paused"; r.stop(); } }));
    try { r.start(waitingForAudio.current ? AUDIO_SLICE_MS : 1000); }
    catch {
      done.current = null;
      operation.failure();
      release(); setState("error"); setError("Recording could not start. Check the selected input and retry.");
      return false;
    }
    setState(waitingForAudio.current ? "starting" : "recording");
    watchLevel(s, audioReady);
    timer.current = window.setInterval(() => {
      if (waitingForAudio.current) {
        // A stalled input must not leave the microphone open indefinitely.
        if (performance.now() - since.current >= 8000 && r.state === "recording") r.stop();
        return;
      }
      const t = accumulated.current + (r.state === "recording" ? (performance.now() - since.current) / 1000 : 0);
      setElapsed(t);
      if (t >= MAX_RECORDING_SECONDS && r.state === "recording") r.stop();
    }, 250);
    return true;
  }, [kind, release]);

  const stop = useCallback(() => { if (rec.current && rec.current.state !== "inactive") { pausedAtStop.current = rec.current.state === "paused"; rec.current.stop(); } }, []);
  const pause = useCallback(() => {
    const r = rec.current;
    if (r?.state === "recording") {
      r.pause();
      if (!waitingForAudio.current) accumulated.current += (performance.now() - since.current) / 1000;
      setState("paused");
    }
  }, []);
  const resume = useCallback(() => {
    const r = rec.current;
    if (r?.state === "paused") {
      r.resume();
      since.current = performance.now();
      setState(waitingForAudio.current ? "starting" : "recording");
    }
  }, []);
  const fail = useCallback((e: unknown, what: string) => {
    const name = (e as { name?: string })?.name;
    setState(name === "NotAllowedError" ? "denied" : "error");
    setError(mediaErrorMessage(e, what));
  }, []);

  const cancelRequest = () => {
    request.current++;
    if (!rec.current) setState("idle");
  };
  const startMicrophone = async (deviceId: string, onStop: (b: Blob | null, seconds: number) => void) => {
    const id = ++request.current;
    setError("");
    setState("asking");
    try {
      const source = await openMicrophone(deviceId || undefined);
      if (id !== request.current) {
        source.getTracks().forEach(track => track.stop());
        return;
      }
      start(source, onStop);
    } catch (e) {
      if (id === request.current) fail(e, "microphone");
    }
  };

  return { state, elapsed, error, level, start, startMicrophone, cancelRequest, stop, pause, resume };
}

/** Asks for the microphone. Call only from a button the user pressed. */
export async function openMicrophone(deviceId?: string): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: { deviceId: deviceId ? { exact: deviceId } : undefined, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: false,
    });
  } catch (error) {
    // Some browser/device combinations report NotFoundError before checking
    // permissions. Only override the device error for a confirmed denial.
    if ((error as {name?: string} | null)?.name !== "NotAllowedError") {
      let permission: PermissionStatus | undefined;
      try {
        permission = await navigator.permissions?.query({ name: "microphone" as PermissionName });
      } catch { /* Some browsers do not support this permission descriptor. */ }
      if (permission?.state === "denied") {
        throw new DOMException("Microphone access denied", "NotAllowedError");
      }
    }
    throw error;
  }
}
