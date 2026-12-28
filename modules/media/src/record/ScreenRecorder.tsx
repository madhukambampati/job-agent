import { recordingName } from "./filename";
import { MediaPreview } from "../MediaPreview";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Button, Field, ToolText, useToolText } from "@platform/ui";
import { download, formatTime } from "../audio/browser";
import { mediaErrorMessage, useStreamRecorder } from "./useRecorder";
import { LevelMeter, MicSelect, RecordingBadge } from "./parts";

type Mode = "screen" | "screen-camera" | "camera";
interface Take { id: number; blob: Blob; seconds: number; at: Date; mode: Mode }

const MODES: Record<Mode, string> = { screen: "Screen (a tab, window or whole screen)", "screen-camera": "Screen with my camera in a corner", camera: "Camera only" };
const extOf = (b: Blob) => (b.type.includes("mp4") ? "mp4" : "webm");

export function displaySupported() {
  return typeof globalThis.navigator?.mediaDevices?.getDisplayMedia === "function";
}

/**
 * Draws the screen and a camera bubble onto a canvas and returns the canvas stream. The camera sits in
 * the bottom-right corner at a quarter of the width.
 */
function composite(screen: MediaStream, camera: MediaStream) {
  const sv = document.createElement("video"), cv = document.createElement("video");
  for (const [v, s] of [[sv, screen], [cv, camera]] as const) {
    v.srcObject = s;
    v.muted = true;
    v.playsInline = true;
  }
  const canvas = document.createElement("canvas");
  const settings = screen.getVideoTracks()[0]?.getSettings() ?? {};
  canvas.width = Math.min(3840, settings.width ?? 1920);
  canvas.height = Math.min(2160, settings.height ?? 1080);
  const g = canvas.getContext("2d")!;
  let raf = 0, live = true;
  const draw = () => {
    if (!live) return;
    if (sv.videoWidth && (sv.videoWidth !== canvas.width || sv.videoHeight !== canvas.height)) { canvas.width = sv.videoWidth; canvas.height = sv.videoHeight; }
    g.drawImage(sv, 0, 0, canvas.width, canvas.height);
    if (cv.videoWidth) {
      const w = Math.round(canvas.width / 4), h = Math.round((w * cv.videoHeight) / cv.videoWidth), m = Math.round(canvas.width / 60);
      const x = canvas.width - w - m, y = canvas.height - h - m;
      g.save();
      g.beginPath();
      g.roundRect(x, y, w, h, Math.round(w / 12));
      g.clip();
      g.drawImage(cv, x, y, w, h);
      g.restore();
    }
    raf = requestAnimationFrame(draw);
  };
  let stream: MediaStream | undefined;
  let timer: number | undefined;
  let retry: number | undefined;
  let resume: (() => void) | undefined;
  const ready = Promise.all([sv.play(), cv.play()]).then(async () => {
    // WebKit can resolve play() and report HAVE_ENOUGH_DATA while drawImage
    // still paints a transparent camera frame. Probe only alpha at startup
    // so opaque black video also qualifies. The source deadline bounds retries.
    const probe = document.createElement("canvas");
    probe.width = probe.height = 1;
    const pixel = probe.getContext("2d", { willReadFrequently: true })!;
    const paintable = (v: HTMLVideoElement) => {
      if (!v.videoWidth || !v.videoHeight || v.readyState < v.HAVE_CURRENT_DATA) return false;
      pixel.clearRect(0, 0, 1, 1);
      pixel.drawImage(v, 0, 0, 1, 1);
      return pixel.getImageData(0, 0, 1, 1).data[3] !== 0;
    };
    while (live && (!paintable(sv) || !paintable(cv))) {
      await new Promise<void>(resolve => {
        resume = resolve;
        retry = window.setTimeout(resolve, 1000 / 30);
      });
      resume = undefined;
    }
    if (!live) return;
    draw();
    stream = canvas.captureStream(30);
    // Background tabs can suspend requestAnimationFrame.
    timer = window.setInterval(() => {
      if (document.hidden) { cancelAnimationFrame(raf); draw(); }
    }, 1000 / 15);
    return stream;
  });
  const stop = () => {
    live = false;
    window.clearTimeout(retry);
    resume?.();
    cancelAnimationFrame(raf);
    window.clearInterval(timer);
    stream?.getTracks().forEach(t => t.stop());
    sv.srcObject = null;
    cv.srcObject = null;
  };
  return { ready, stop };
}

export default function ScreenRecorder({ onEdit }: { onEdit?: (file:File)=>void } = {}) {
  const tx=useToolText();
  const r = useStreamRecorder("video");
  const [selectedMode, setMode] = useState<Mode>(onEdit ? "camera" : "screen");
  const [mic, setMic] = useState(true);
  const [micId, setMicId] = useState("");
  const [systemAudio, setSystemAudio] = useState(true);
  const [takes, setTakes] = useState<Take[]>([]);
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(false);
  const preview = useRef<HTMLVideoElement>(null);
  const cleanup = useRef<(() => void) | null>(null);
  const id = useId();
  const recording = r.state === "recording" || r.state === "paused";
  const canScreen = displaySupported();
  // Never silently switch a request for screen capture to the user's camera.
  const mode = canScreen || selectedMode === "camera" ? selectedMode : null;

  const request = useRef(0);
  const dispose = useCallback(() => {
    request.current++;
    cleanup.current?.();
    cleanup.current = null;
  }, []);
  const cancelRequest = useCallback(() => {
    dispose();
    setStarting(false);
  }, [dispose]);
  useEffect(() => {
    window.addEventListener("pagehide", cancelRequest);
    return () => {
      window.removeEventListener("pagehide", cancelRequest);
      dispose();
    };
  }, [cancelRequest, dispose]);

  const start = async () => {
    if (!mode) return;
    setError(""); setStarting(true);
    const id=++request.current;
    const opened: MediaStream[] = [];
    let deadline: number | undefined;
    const stopAll = () => {
      window.clearTimeout(deadline);
      opened.forEach(s => s.getTracks().forEach(t => t.stop()));
    };
    let extraStop=()=>{};
    // The canvas/mixer tracks do not propagate "ended" from the display or camera.
    // End the entire take, including any pending permission request, with the original source.
    let capturing = false;
    const ended = () => {
      if (id !== request.current) return;
      if (capturing) {
        r.stop();
      } else {
        ++request.current;
        setStarting(false);
        setError("Sharing ended before recording started. Choose your sources again.");
      }
      cleanup.current?.();
      cleanup.current = null;
    };
    const watchSource = (source: MediaStream) => {
      // Start the limit only once a source is live. An unanswered secondary
      // permission must not keep the first source open indefinitely.
      deadline ??= window.setTimeout(() => {
        if (id !== request.current || capturing) return;
        cancelRequest();
        setError(tx("Recording timed out. Capture stopped. Check browser and device permissions, then try again or select fewer sources."));
      }, 60_000);
      for (const t of source.getTracks()) {
        if (t.readyState === "ended") { ended(); break; }
        t.addEventListener("ended", ended, { once: true });
      }
    };
    cleanup.current=()=>{extraStop();stopAll();};
    const expired=()=>{ if(id===request.current)return false;stopAll();return true; };
    let source = mode === "camera" ? "camera" : "screen";
    try {
      let video: MediaStream;
      if (mode === "camera") {
        video = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
        opened.push(video); if(expired()) return; watchSource(video); if(expired()) return;
      } else {
        const screen = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 30 } }, audio: systemAudio });
        opened.push(screen); if(expired()) return; watchSource(screen); if(expired()) return;
        if (mode === "screen-camera") {
          source = "camera";
          const cam = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 } }, audio: false });
          opened.push(cam); if(expired()) return; watchSource(cam); if(expired()) return;
          const c = composite(screen, cam);
          extraStop = c.stop;
          const combined = await c.ready;
          if (expired() || !combined) return;
          video = combined;
        } else video = screen;
      }
      // Mix the microphone and any shared tab or system audio into one track.
      const audioIn: MediaStream[] = [];
      const shared = opened[0]!.getAudioTracks();
      if (shared.length) audioIn.push(new MediaStream(shared));
      if (mic) {
        source = "microphone";
        const m = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: micId ? { exact: micId } : undefined, echoCancellation: true, noiseSuppression: true }, video: false });
        opened.push(m); if(expired()) return; watchSource(m); if(expired()) return; audioIn.push(m);
      }
      let audioTracks: MediaStreamTrack[] = [], ctx: AudioContext | null = null;
      if (audioIn.length === 1) audioTracks = audioIn[0]!.getAudioTracks();
      else if (audioIn.length > 1) {
        const mixer = new AudioContext();
        ctx = mixer;
        cleanup.current = () => { extraStop(); stopAll(); void mixer.close(); };
        const dest = ctx.createMediaStreamDestination();
        audioIn.forEach((s) => ctx!.createMediaStreamSource(s).connect(dest));
        audioTracks = dest.stream.getAudioTracks();
      }
      const out = new MediaStream([...video.getVideoTracks(), ...audioTracks]);
      if (preview.current) { preview.current.srcObject = new MediaStream(video.getVideoTracks()); void preview.current.play().catch(() => {}); }
      cleanup.current = () => { extraStop(); stopAll(); void ctx?.close(); if (preview.current) preview.current.srcObject = null; };
      window.clearTimeout(deadline);
      const takeMode = mode;
      const started=r.start(out, (b, seconds) => {
        if (request.current!==id) return;
        cleanup.current?.(); cleanup.current = null;
        if (b) setTakes((t) => [{ id: Date.now(), blob: b, seconds, at: new Date(), mode: takeMode }, ...t]);
      });
      capturing = !!started;
      if (!capturing) { cleanup.current?.(); cleanup.current = null; }
    } catch (e) {
      if (request.current!==id) return;
      cleanup.current?.(); cleanup.current=null;
      setError(mediaErrorMessage(e, source));
    }
    setStarting(false);
  };

  return (
    <div className="space-y-5">
      <section className="space-y-4 rounded-xl border bg-card p-4" aria-labelledby={`${id}-h`}>
        <h2 id={`${id}-h`} className="font-semibold">{tx("New recording")}</h2>
        {r.state === "unsupported" ? <p className="text-sm text-muted-foreground">This browser can't record video.</p> : (
          <>
            {starting && <p role="status">{tx("Waiting for access. Check the permission prompts. If setup stalls, open sources close after 60 seconds.")}</p>}
            {!recording && !starting && (
              <>
                <p className="rounded-lg border border-primary/30 bg-accent/50 p-3 text-sm">
                  {onEdit || !canScreen ? tx("Allow access only to what you want to record. Stop ends capture. Your recording stays on this device.") : <>
                  Recording starts only when you press <strong>Start recording</strong> and choose what to share in your browser's window.
                  Your browser shows that it is recording until you press Stop or end sharing. The video stays on this device and is never uploaded.</>}
                </p>
                <fieldset className="space-y-2" aria-describedby={canScreen ? undefined : `${id}-screen-help`}>
                  <legend className="mb-1 text-sm font-medium">{tx("What to record")}</legend>
                  {(Object.keys(MODES) as Mode[]).map((m) => (
                    <label key={m} className={`flex items-center gap-2 text-sm ${m !== "camera" && !canScreen ? "opacity-50" : ""}`}>
                      <input type="radio" name={`${id}-mode`} value={m} checked={mode === m} disabled={m !== "camera" && !canScreen} onChange={() => setMode(m)} /> {tx(MODES[m])}
                    </label>
                  ))}
                  {!canScreen && <p id={`${id}-screen-help`} className="text-sm text-muted-foreground">
                    <ToolText text="Screen recording isn't available in this browser. To record video, choose {camera}." vars={{ camera: tx("Camera only") }} />
                  </p>}
                </fieldset>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={mic} onChange={(e) => setMic(e.target.checked)} /> {tx("Record my microphone")}</label>
                  {mode && mode !== "camera" && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={systemAudio} onChange={(e) => setSystemAudio(e.target.checked)} /> Include sound from the shared tab or screen, if the browser offers it</label>}
                </div>
                {mic && <Field label={tx("Microphone")} className="max-w-sm">{(f) => <MicSelect id={f.id} value={micId} onChange={setMicId} refreshKey={r.state} />}</Field>}
              </>
            )}
            {recording && <div className="space-y-3"><RecordingBadge elapsed={r.elapsed} paused={r.state === "paused"} />{mic && <LevelMeter level={r.level} label="Sound level" />}</div>}
            <video ref={preview} muted playsInline aria-label="Live preview of what is being recorded" className={`w-full max-w-2xl rounded-lg border bg-black ${recording ? "" : "hidden"}`} />
            <div className="flex flex-wrap gap-2">
              {!recording ? (
                starting ? <Button onClick={cancelRequest}>{tx("Cancel recording request")}</Button>
                  : <Button variant="primary" disabled={!mode} onClick={() => void start()}>{tx("Start recording")}</Button>
              ) : (
                <>
                  <Button variant="primary" onClick={r.stop}>{tx("Stop")}</Button>
                  {r.state === "recording" ? <Button onClick={r.pause}>{tx("Pause")}</Button> : <Button onClick={r.resume}>{tx("Resume")}</Button>}
                </>
              )}
            </div>
            {(error || r.error) && <p role="alert" className="text-sm font-medium text-destructive">{error || r.error}</p>}
          </>
        )}
      </section>

      {takes.length > 0 && (
        <section className="space-y-3" aria-labelledby={`${id}-t`}>
          <h2 id={`${id}-t`} className="font-semibold">{tx("Your recordings (this tab only)")}</h2>
          <ul className="grid gap-4 md:grid-cols-2">
            {takes.map((t, i) => <TakeCard key={t.id} onEdit={onEdit} take={t} n={takes.length - i} onDelete={() => setTakes((all) => all.filter((x) => x.id !== t.id))} />)}
          </ul>
          <p className="text-xs text-muted-foreground">Recordings are kept in memory and disappear when you close the tab. WebM plays in Chrome, Edge, Firefox and VLC, and uploads to most video sites.</p>
        </section>
      )}
    </div>
  );
}

function TakeCard({ take, n, onDelete, onEdit }: { take: Take; n: number; onDelete: () => void; onEdit?:(file:File)=>void }) {
  const tx=useToolText();
  const [url, setUrl] = useState("");
  useEffect(() => { const u = URL.createObjectURL(take.blob); setUrl(u); return () => URL.revokeObjectURL(u); }, [take.blob]);
  const name = recordingName("recording", take.at, extOf(take.blob));
  return (
    <li className="space-y-2 rounded-xl border bg-card p-3">
      {url && <MediaPreview kind="video" src={url} label={tx("Recording {number}",{number:n})} className="w-full rounded-lg bg-black" />}
      <p className="text-sm"><span className="font-medium">{tx("Recording {number}",{number:n})}</span> <span className="text-muted-foreground">· {take.at.toLocaleTimeString()} · {formatTime(take.seconds).replace(/\.\d+$/, "")} · {(take.blob.size / 1048576).toFixed(1)} MB</span></p>
      <div className="flex flex-wrap gap-2">
        {onEdit&&<Button variant="primary" onClick={()=>onEdit(new File([take.blob],name,{type:take.blob.type.split(";")[0]}))}>{tx("Edit this recording")}</Button>}
        <Button variant="primary" onClick={() => download(take.blob, name)}>{tx("Download")} {extOf(take.blob).toUpperCase()}</Button>
        <Button variant="ghost" onClick={onDelete} aria-label={tx("Delete recording {number}",{number:n})}>{tx("Delete")}</Button>
      </div>
    </li>
  );
}
