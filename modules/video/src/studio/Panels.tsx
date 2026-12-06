import { useEffect, useRef, useState } from "react";
import { Button } from "@platform/ui";
import { download, formatTime } from "@platform/media/audio-browser";
import { ASPECTS, FPS_CHOICES, newId, outputSize, projectDuration, type Aspect, type Caption, type Resolution, type VProject } from "../engine/project";
import { parseSubtitles, shiftCaptions, toSrt, toVtt } from "../engine/captions";
import { encodableResolutions, exportVideo, exportWarning, type Container, type ExportResult, type QualityName } from "../browser/export";
import type { MediaSource } from "../browser/sources";
import { Labeled, NumberField, Section, selectClass } from "./controls";

export function ProjectSettings({ project, onChange }: { project: VProject; onChange: (patch: Partial<VProject>) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <Labeled label="Format">{(id) => (
        <select id={id} value={project.aspect} onChange={(e) => onChange({ aspect: e.target.value as Aspect })} className={selectClass}>
          {Object.entries(ASPECTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      )}</Labeled>
      <Labeled label="Frame rate">{(id) => (
        <select id={id} value={project.fps} onChange={(e) => onChange({ fps: Number(e.target.value) })} className={selectClass}>
          {FPS_CHOICES.map((f) => <option key={f} value={f}>{f} fps</option>)}
        </select>
      )}</Labeled>
      <Labeled label="Background">{(id) => <input id={id} type="color" value={project.background.slice(0, 7)} onChange={(e) => onChange({ background: e.target.value })} className="h-9 w-full rounded border" />}</Labeled>
    </div>
  );
}

export function CaptionsPanel({ project, playhead, onChange, onSeek }: { project: VProject; playhead: number; onChange: (patch: Partial<VProject>) => void; onSeek: (t: number) => void }) {
  const [msg, setMsg] = useState("");
  const [shift, setShift] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const caps = [...project.captions].sort((a, b) => a.start - b.start);
  const set = (captions: Caption[]) => onChange({ captions });
  const upd = (id: string, patch: Partial<Caption>) => set(project.captions.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const st = project.captionStyle;
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Type captions yourself or import an .srt or .vtt file. Automatic captions need a local speech model and aren't available yet.</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => { const start = playhead; set([...project.captions, { id: newId("cap"), start, end: start + 2, text: "New caption" }]); setMsg(`Caption added at ${formatTime(start)}.`); }}>Add caption at playhead</Button>
        <Button onClick={() => fileRef.current?.click()}>Import SRT or VTT</Button>
        <input ref={fileRef} type="file" accept=".srt,.vtt,text/vtt" className="hidden" aria-label="Subtitle file" onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          try {
            if (f.size > 5_000_000) throw new Error("That subtitle file is too large.");
            const { captions, skipped } = parseSubtitles(await f.text());
            set(captions);
            setMsg(`Imported ${captions.length} caption${captions.length === 1 ? "" : "s"}${skipped ? `; ${skipped} with invalid times skipped` : ""}.`);
          } catch (err) { setMsg(err instanceof Error ? err.message : "That file couldn't be read."); }
        }} />
        <Button disabled={!caps.length} onClick={() => download(new Blob([toSrt(caps)], { type: "application/x-subrip" }), "captions.srt")}>Download SRT</Button>
        <Button disabled={!caps.length} onClick={() => download(new Blob([toVtt(caps)], { type: "text/vtt" }), "captions.vtt")}>Download VTT</Button>
      </div>
      {msg && <p role="status" className="text-sm text-muted-foreground">{msg}</p>}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={project.burnCaptions} onChange={(e) => onChange({ burnCaptions: e.target.checked })} /> Show captions in the video (burned in)</label>
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="Text size" suffix="% of height" value={st.size * 100} min={2} max={15} step={0.5} onCommit={(v) => onChange({ captionStyle: { ...st, size: v / 100 } })} className="w-full" />
        <Labeled label="Position">{(id) => <select id={id} value={st.position} onChange={(e) => onChange({ captionStyle: { ...st, position: e.target.value as "top" | "bottom" } })} className={selectClass}><option value="bottom">Bottom</option><option value="top">Top</option></select>}</Labeled>
        <Labeled label="Text colour">{(id) => <input id={id} type="color" value={st.color.slice(0, 7)} onChange={(e) => onChange({ captionStyle: { ...st, color: e.target.value } })} className="h-9 w-full rounded border" />}</Labeled>
        <label className="flex items-end gap-2 pb-1.5 text-sm"><input type="checkbox" checked={!!st.background} onChange={(e) => onChange({ captionStyle: { ...st, background: e.target.checked ? "rgba(0,0,0,0.6)" : "" } })} /> Dark box</label>
      </div>
      {caps.length > 0 && (
        <div className="flex items-end gap-2">
          <NumberField label="Shift all by" suffix="s" value={shift} min={-600} max={600} step={0.1} onCommit={setShift} />
          <Button disabled={!shift} onClick={() => { set(shiftCaptions(project.captions, shift)); setMsg(`Moved all captions ${shift > 0 ? "later" : "earlier"} by ${Math.abs(shift)} s.`); setShift(0); }}>Shift</Button>
        </div>
      )}
      <ol className="max-h-80 space-y-2 overflow-y-auto" aria-label="Captions">
        {caps.map((c, i) => (
          <li key={c.id} className="space-y-1 rounded-lg border p-2">
            <div className="flex flex-wrap items-end gap-2">
              <NumberField label={`#${i + 1} start`} suffix="s" value={c.start} min={0} onCommit={(v) => upd(c.id, { start: v, end: Math.max(v + 0.1, c.end) })} className="w-24" />
              <NumberField label="end" suffix="s" value={c.end} min={c.start + 0.1} onCommit={(v) => upd(c.id, { end: v })} className="w-24" />
              <Button variant="ghost" onClick={() => onSeek(c.start)}>Go to</Button>
              <Button variant="ghost" onClick={() => set(project.captions.filter((x) => x.id !== c.id))} aria-label={`Delete caption ${i + 1}`}>Delete</Button>
            </div>
            <textarea value={c.text} rows={2} maxLength={500} onChange={(e) => upd(c.id, { text: e.target.value })} aria-label={`Caption ${i + 1} text`} className="w-full rounded border bg-background px-2 py-1 text-sm" />
          </li>
        ))}
      </ol>
    </div>
  );
}

export function ExportPanel({ project, sources, onBusy }: { project: VProject; sources: Map<string, MediaSource>; onBusy: (b: boolean) => void }) {
  const [container, setContainer] = useState<Container>("mp4");
  const [resolution, setResolution] = useState<Resolution>(1080);
  const [quality, setQuality] = useState<QualityName>("high");
  const [allowed, setAllowed] = useState<Resolution[] | null>(null);
  const [progress, setProgress] = useState<{ f: number; stage: string } | null>(null);
  const [result, setResult] = useState<(ExportResult & { url: string; name: string }) | null>(null);
  const [error, setError] = useState("");
  const abort = useRef<AbortController | null>(null);
  const duration = projectDuration(project);

  useEffect(() => {
    let live = true;
    setAllowed(null);
    void encodableResolutions(project, container).then((r) => { if (!live) return; setAllowed(r); if (r.length && !r.includes(resolution)) setResolution(r.includes(1080) ? 1080 : r.at(-1)!); });
    return () => { live = false; };
  }, [project.aspect, project.fps, container]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  const size = outputSize(project.aspect, resolution);
  const warn = exportWarning(project, { container, resolution, quality });
  const run = async () => {
    setError(""); setResult(null); onBusy(true);
    abort.current = new AbortController();
    try {
      const r = await exportVideo(project, sources, { container, resolution, quality }, (f, stage) => setProgress({ f, stage }), abort.current.signal);
      const name = `video-${size.width}x${size.height}.${container}`;
      setResult({ ...r, url: URL.createObjectURL(r.blob), name });
    } catch (e) {
      setError((e as Error).name === "AbortError" ? "Export cancelled." : e instanceof Error && e.message ? e.message : "The export failed.");
    }
    setProgress(null); onBusy(false); abort.current = null;
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        <Labeled label="File type">{(id) => <select id={id} value={container} onChange={(e) => setContainer(e.target.value as Container)} className={selectClass}><option value="mp4">MP4</option><option value="webm">WebM</option></select>}</Labeled>
        <Labeled label="Resolution">{(id) => (
          <select id={id} value={resolution} onChange={(e) => setResolution(Number(e.target.value) as Resolution)} className={selectClass} disabled={!allowed?.length}>
            {([480, 720, 1080, 2160] as Resolution[]).map((r) => <option key={r} value={r} disabled={allowed ? !allowed.includes(r) : false}>{r === 2160 ? "4K" : `${r}p`}{allowed && !allowed.includes(r) ? " (not supported here)" : ""}</option>)}
          </select>
        )}</Labeled>
        <Labeled label="Quality">{(id) => <select id={id} value={quality} onChange={(e) => setQuality(e.target.value as QualityName)} className={selectClass}><option value="high">High</option><option value="medium">Medium</option><option value="small">Smaller file</option></select>}</Labeled>
      </div>
      <p className="text-xs text-muted-foreground">{size.width} × {size.height}, {project.fps} fps, {formatTime(duration)}. Rendering happens on this device and can take longer than the video itself. No watermark is added.</p>
      {allowed && !allowed.length && <p role="alert" className="text-sm font-medium text-destructive">This browser can't encode {container.toUpperCase()} video. Try the other file type, or a recent Chrome, Edge or Firefox.</p>}
      {warn && <p role="alert" className="text-sm text-amber-700 dark:text-amber-400">{warn}</p>}
      {!progress ? (
        <Button variant="primary" disabled={!duration || !allowed?.length} onClick={() => void run()}>Export video</Button>
      ) : (
        <div className="space-y-2">
          <div role="progressbar" aria-label="Export progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.f * 100)} className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${progress.f * 100}%` }} /></div>
          <p className="text-sm text-muted-foreground" aria-live="polite">{progress.stage}</p>
          <Button onClick={() => abort.current?.abort()}>Cancel</Button>
        </div>
      )}
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      {result && (
        <div className="space-y-2 rounded-lg border p-3">
          <p className="text-sm font-medium">Ready: {result.name} · {(result.blob.size / 1048576).toFixed(1)} MB · {result.videoCodec}{result.audioCodec ? ` + ${result.audioCodec}` : ", no sound"}</p>
          <video src={result.url} controls aria-label="Exported video" className="max-h-64 w-full rounded bg-black" />
          <Button variant="primary" onClick={() => download(result.blob, result.name)}>Download video</Button>
          {result.audioCodec === "Opus" && container === "mp4" && <p className="text-xs text-muted-foreground">This browser can't encode AAC, so the sound is Opus. It plays in Chrome, Edge, Firefox and VLC; some Apple apps can't play Opus in MP4. Choose WebM, or export from Safari or Chrome on Windows/Mac for AAC.</p>}
        </div>
      )}
    </div>
  );
}

export { Section };
