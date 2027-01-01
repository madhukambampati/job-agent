import { beginToolOperation } from "@platform/core";
import { MediaPreview } from "@platform/media/preview";
import { useToolText } from "@platform/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, focusResult, OutputFile, SendTo } from "@platform/ui";
import { download, formatTime } from "@platform/media/audio-browser";
import { ASPECTS, FPS_CHOICES, newId, outputSize, projectDuration, type Aspect, type Caption, type Resolution, type VProject } from "../engine/project";
import { parseSubtitles, shiftCaptions, toSrt, toVtt } from "../engine/captions";
import { CODEC_NAMES, encodableResolutions, exportVideo, exportWarning, OpusConsentRequired, pickCodecs, type Container, type ExportResult, type QualityName } from "../browser/export";
import type { MediaSource } from "../browser/sources";
import { Labeled, NumberField, Section, selectClass } from "./controls";

export function ProjectSettings({ project, onChange }: { project: VProject; onChange: (patch: Partial<VProject>) => void }) {
  const tx = useToolText();
  return (
    <div className="grid grid-cols-2 gap-2">
      <Labeled label={tx("Format")}>{(id) => (
        <select id={id} value={project.aspect} onChange={(e) => onChange({ aspect: e.target.value as Aspect })} className={selectClass}>
          {Object.entries(ASPECTS).map(([k, v]) => <option key={k} value={k}>{tx(v.label)}</option>)}
        </select>
      )}</Labeled>
      <Labeled label={tx("Frame rate")}>{(id) => (
        <select id={id} value={project.fps} onChange={(e) => onChange({ fps: Number(e.target.value) })} className={selectClass}>
          {FPS_CHOICES.map((f) => <option key={f} value={f}>{f} fps</option>)}
        </select>
      )}</Labeled>
      <Labeled label={tx("Background")}>{(id) => <input id={id} type="color" value={project.background.slice(0, 7)} onChange={(e) => onChange({ background: e.target.value })} className="h-9 w-full rounded border" />}</Labeled>
    </div>
  );
}

export function CaptionsPanel({ project, playhead, onChange, onSeek }: { project: VProject; playhead: number; onChange: (patch: Partial<VProject>) => void; onSeek: (t: number) => void }) {
  const tx = useToolText();
  const [msg, setMsg] = useState("");
  const [shift, setShift] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const caps = [...project.captions].sort((a, b) => a.start - b.start);
  const set = (captions: Caption[]) => onChange({ captions });
  const upd = (id: string, patch: Partial<Caption>) => set(project.captions.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const st = project.captionStyle;
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">{tx("Type captions yourself or import an .srt or .vtt file. Automatic captions need a local speech model and aren't available yet.")}</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => { const start = playhead; set([...project.captions, { id: newId("cap"), start, end: start + 2, text: "New caption" }]); setMsg(`Caption added at ${formatTime(start)}.`); }}>{tx("Add caption at playhead")}</Button>
        <Button onClick={() => fileRef.current?.click()}>{tx("Import SRT or VTT")}</Button>
        <input ref={fileRef} type="file" accept=".srt,.vtt,text/vtt" className="hidden" aria-label={tx("Subtitle file")} onChange={async (e) => {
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
        <Button disabled={!caps.length} onClick={() => download(new Blob([toSrt(caps)], { type: "application/x-subrip" }), "captions.srt")}>{tx("Download SRT")}</Button>
        <Button disabled={!caps.length} onClick={() => download(new Blob([toVtt(caps)], { type: "text/vtt" }), "captions.vtt")}>{tx("Download VTT")}</Button>
      </div>
      {msg && <p role="status" className="text-sm text-muted-foreground">{msg}</p>}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={project.burnCaptions} onChange={(e) => onChange({ burnCaptions: e.target.checked })} /> {tx("Show captions in the video (burned in)")}</label>
      <div className="grid grid-cols-2 gap-2">
        <NumberField label={tx("Text size")} suffix="% of height" value={st.size * 100} min={2} max={15} step={0.5} onCommit={(v) => onChange({ captionStyle: { ...st, size: v / 100 } })} className="w-full" />
        <Labeled label={tx("Position")}>{(id) => <select id={id} value={st.position} onChange={(e) => onChange({ captionStyle: { ...st, position: e.target.value as "top" | "bottom" } })} className={selectClass}><option value="bottom">{tx("Bottom")}</option><option value="top">{tx("Top")}</option></select>}</Labeled>
        <Labeled label={tx("Text colour")}>{(id) => <input id={id} type="color" value={st.color.slice(0, 7)} onChange={(e) => onChange({ captionStyle: { ...st, color: e.target.value } })} className="h-9 w-full rounded border" />}</Labeled>
        <label className="flex items-end gap-2 pb-1.5 text-sm"><input type="checkbox" checked={!!st.background} onChange={(e) => onChange({ captionStyle: { ...st, background: e.target.checked ? "rgba(0,0,0,0.6)" : "" } })} /> {tx("Dark box")}</label>
      </div>
      {caps.length > 0 && (
        <div className="flex items-end gap-2">
          <NumberField label={tx("Shift all by")} suffix="s" value={shift} min={-600} max={600} step={0.1} onCommit={setShift} />
          <Button disabled={!shift} onClick={() => { set(shiftCaptions(project.captions, shift)); setMsg(`Moved all captions ${shift > 0 ? "later" : "earlier"} by ${Math.abs(shift)} s.`); setShift(0); }}>{tx("Shift")}</Button>
        </div>
      )}
      <ol className="max-h-80 space-y-2 overflow-y-auto" aria-label={tx("Captions")}>
        {caps.map((c, i) => (
          <li key={c.id} className="space-y-1 rounded-lg border p-2">
            <div className="flex flex-wrap items-end gap-2">
              <NumberField label={`#${i + 1} start`} suffix="s" value={c.start} min={0} onCommit={(v) => upd(c.id, { start: v, end: Math.max(v + 0.1, c.end) })} className="w-24" />
              <NumberField label={tx("end")} suffix="s" value={c.end} min={c.start + 0.1} onCommit={(v) => upd(c.id, { end: v })} className="w-24" />
              <Button variant="ghost" onClick={() => onSeek(c.start)}>{tx("Go to")}</Button>
              <Button variant="ghost" onClick={() => set(project.captions.filter((x) => x.id !== c.id))} aria-label={`Delete caption ${i + 1}`}>{tx("Delete")}</Button>
            </div>
            <textarea value={c.text} rows={2} maxLength={500} onChange={(e) => upd(c.id, { text: e.target.value })} aria-label={`Caption ${i + 1} text`} className="w-full rounded border bg-background px-2 py-1 text-sm" />
          </li>
        ))}
      </ol>
    </div>
  );
}

export function ExportPanel({ project, sources, onBusy }: { project: VProject; sources: Map<string, MediaSource>; onBusy: (b: boolean) => void }) {
  const tx = useToolText();
  const [container, setContainer] = useState<Container>("mp4");
  const [resolution, setResolution] = useState<Resolution>(1080);
  const [quality, setQuality] = useState<QualityName>("high");
  const [allowed, setAllowed] = useState<Resolution[] | null>(null);
  const [progress, setProgress] = useState<{ f: number; stage: string } | null>(null);
  const [result, setResult] = useState<(ExportResult & { url: string; name: string }) | null>(null);
  const [error, setError] = useState("");
  const [askOpus, setAskOpus] = useState(false);
  const [codecs, setCodecs] = useState<Awaited<ReturnType<typeof pickCodecs>> | null>(null);
  const [codecError, setCodecError] = useState("");
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const abort = useRef<AbortController | null>(null);
  const duration = projectDuration(project);
  const audioClips = project.tracks.filter(t => !t.mute).flatMap(t => t.clips).filter(c => !c.muted && (c.kind === "audio" || c.kind === "video" && sources.get(c.sourceId)?.hasAudio)).length;
  const resultFile = useMemo(() => result ? new File([result.blob], result.name, { type: result.blob.type }) : null, [result]);
  useEffect(() => { if (result) focusResult(resultHeading.current); }, [result]);

  useEffect(() => {
    let live = true;
    setAllowed(null);
    void encodableResolutions(project, container).then((r) => { if (!live) return; setAllowed(r); if (r.length && !r.includes(resolution)) setResolution(r.includes(1080) ? 1080 : r.at(-1)!); });
    return () => { live = false; };
  }, [project.aspect, project.fps, container]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  const size = outputSize(project.aspect, resolution);
  useEffect(() => {
    let live = true;
    setCodecs(null); setCodecError("");
    void pickCodecs(container, size.width, size.height, project.fps).then(c => { if (live) setCodecs(c); }).catch(() => { if (live) setCodecError("This browser could not check export support. Try another format or reload the page."); });
    return () => { live = false; };
  }, [container, size.width, size.height, project.fps]);
  const warn = exportWarning(project, { container, resolution, quality });
  const run = async (allowOpus = false) => {
    if (abort.current) return;
    const operation = beginToolOperation();
    setAskOpus(false);
    setError(""); setResult(null); onBusy(true);
    abort.current = new AbortController();
    setProgress({ f: 0, stage: "Checking export settings…" });
    try {
      const r = await exportVideo(project, sources, { container, resolution, quality, allowOpus }, (f, stage) => setProgress({ f, stage }), abort.current.signal);
      const name = `video-${size.width}x${size.height}.${container}`;
      setResult({ ...r, url: URL.createObjectURL(r.blob), name });
      if (!abort.current.signal.aborted) {
        if (r.blob.size) operation.success();
        else operation.failure();
      }
    } catch (e) {
      if (!(e instanceof OpusConsentRequired) && !abort.current?.signal.aborted && (e as Error).name !== "AbortError") operation.failure();
      setAskOpus(e instanceof OpusConsentRequired);
      setError((e as Error).name === "AbortError" ? "Export cancelled." : e instanceof Error && e.message ? e.message : "The export failed.");
    }
    setProgress(null); onBusy(false); abort.current = null;
  };

  return (
    <div className="space-y-3">
      <fieldset disabled={Boolean(progress)} className="grid gap-3 sm:grid-cols-3"><legend className="sr-only">{tx("Video export settings")}</legend>
        <Labeled label={tx("File type")}>{(id) => <select id={id} value={container} onChange={(e) => { setContainer(e.target.value as Container); setError(""); setAskOpus(false); }} className={selectClass}><option value="mp4">MP4</option><option value="webm">WebM</option></select>}</Labeled>
        <Labeled label={tx("Resolution")}>{(id) => (
          <select id={id} value={resolution} onChange={(e) => setResolution(Number(e.target.value) as Resolution)} className={selectClass} disabled={!allowed?.length}>
            {([480, 720, 1080, 2160] as Resolution[]).map((r) => <option key={r} value={r} disabled={allowed ? !allowed.includes(r) : false}>{r === 2160 ? "4K" : `${r}p`}{allowed && !allowed.includes(r) ? tx(" (not supported here)") : ""}</option>)}
          </select>
        )}</Labeled>
        <Labeled label={tx("Quality")}>{(id) => <select id={id} value={quality} onChange={(e) => setQuality(e.target.value as QualityName)} className={selectClass}><option value="high">{tx("High")}</option><option value="medium">{tx("Medium")}</option><option value="small">{tx("Smaller file")}</option></select>}</Labeled>
      </fieldset>
      <p className="text-xs text-muted-foreground">{size.width} × {size.height}, {project.fps} fps, {formatTime(duration)}. {tx("Rendering happens on this device and can take longer than the video itself. No watermark is added.")}</p>
      <p className="text-sm">{audioClips ? `${audioClips} unmuted audio clip${audioClips === 1 ? "" : "s"}. Sound is mixed and checked during export.` : tx("No unmuted clips contain an audio track. This export will have no sound.")}</p>
      {codecs ? <p className="text-xs text-muted-foreground">Video: {codecs.video ? CODEC_NAMES[codecs.video] ?? codecs.video : tx("unsupported")}{audioClips ? ` · Audio: ${codecs.audio ? CODEC_NAMES[codecs.audio] ?? codecs.audio : "unsupported"}` : ""}.</p> : <p role="status" className="text-xs text-muted-foreground">{tx("Checking supported export codecs…")}</p>}
      {container === "mp4" && audioClips > 0 && codecs?.audio === "opus" && <p role="note" className="rounded-lg border border-warning/50 bg-warning/10 p-3 text-sm">{tx("AAC encoding is unavailable here. This MP4 will use H.264 video with Opus audio, which some apps and devices cannot play. Choose WebM or use a browser with AAC encoding for your destination.")}</p>}
      {codecs && audioClips > 0 && !codecs.audio && <p role="alert" className="text-sm text-destructive">{tx("This browser cannot encode sound in this format. Choose the other file type, or mute the audio clips to export without sound.")}</p>}
      {codecError && <p role="alert" className="text-sm text-destructive">{codecError}</p>}
      {allowed && !allowed.length && <p role="alert" className="text-sm font-medium text-destructive">This browser can't encode {container.toUpperCase()} video. Try the other file type, or a recent Chrome, Edge or Firefox.</p>}
      {warn && <p role="alert" className="text-sm text-amber-700 dark:text-amber-400">{warn}</p>}
      {!progress ? (
        <Button variant="primary" disabled={!duration || !allowed?.length || !codecs?.video || audioClips > 0 && !codecs?.audio} onClick={() => void run()}>{tx("Export video")}</Button>
      ) : (
        <div className="space-y-2">
          <div role="progressbar" aria-label={tx("Export progress")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.f * 100)} className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-warning" style={{ width: `${progress.f * 100}%` }} /></div>
          <p className="text-sm text-muted-foreground" aria-live="polite">{progress.stage}</p>
          <Button onClick={() => { abort.current?.abort(); setProgress(p => p ? { ...p, stage: "Stopping after the current step…" } : p); }}>{tx("Cancel")}</Button>
        </div>
      )}
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      {askOpus && container === "mp4" && !progress && <Button onClick={() => void run(true)}>{tx("Use Opus audio in MP4")}</Button>}
      {result && (
        <section aria-label={tx("Exported video result")} className="space-y-3 rounded-xl border p-3">
          <h2 ref={resultHeading} tabIndex={-1} className="font-semibold outline-none focus-visible:ring-2 focus-visible:ring-primary">{tx("Video ready")}</h2>
          <OutputFile name={result.name} blob={result.blob} note={`${result.width} × ${result.height} · ${formatTime(result.seconds)} · ${result.videoCodec}${result.audioCodec ? ` + ${result.audioCodec}` : " · no audio track"}`} />
          <MediaPreview kind="video" src={result.url} label={tx("Exported video")} className="max-h-64 w-full rounded bg-black" />
          {result.audioCodec === "Opus" && result.name.endsWith(".mp4") && <p className="text-sm text-muted-foreground">{tx("This saved MP4 contains Opus audio. Some apps and devices cannot play this combination; check it in your destination app before sharing.")}</p>}
          {resultFile && <SendTo files={[resultFile]} from="Video Studio" />}
        </section>
      )}
    </div>
  );
}

export { Section };
