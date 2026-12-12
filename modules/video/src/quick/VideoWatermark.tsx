import { useToolText } from "@platform/ui";
import { useEffect, useRef, useState } from "react";
import { CanvasSink } from "mediabunny";
import { Button, downloadFile, Field, inputClass, SendTo } from "@platform/ui";
import { FilePicker } from "@platform/image-tools/ui";
import { ComparePreview, DEFAULT_AREA, DEFAULT_DONOR, RepairArea, RepairClient, RepairControls, useBlobUrl, type PercentRect, type RepairMethod } from "@platform/image-tools/repair";
import { closeSource, openSource, type MediaSource } from "../browser/sources";
import type { Container } from "../browser/export";
import { canvasBlob, convert } from "./QuickVideoTool";

export default function VideoWatermark() {
  const tx = useToolText();
  const [source, setSource] = useState<MediaSource | null>(null);
  const [area, setArea] = useState<PercentRect>(DEFAULT_AREA);
  const [donor, setDonor] = useState(DEFAULT_DONOR);
  const [method, setMethod] = useState<RepairMethod>("blend");
  const [container, setContainer] = useState<Container>("mp4");
  const [frame, setFrame] = useState<{ blob: Blob; width: number; height: number; time: number } | null>(null);
  const [after, setAfter] = useState<Blob | null>(null);
  const [result, setResult] = useState<File | null>(null);
  const [busy, setBusy] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const client = useRef(new RepairClient()), abort = useRef<AbortController | null>(null);
  const video = useRef<HTMLVideoElement>(null), generation = useRef(0);
  const beforeUrl = useBlobUrl(frame?.blob ?? null), afterUrl = useBlobUrl(after), resultUrl = useBlobUrl(result);
  const invalidate = () => { setAfter(null); setResult(null); setError(""); setNote(""); };
  useEffect(() => () => { generation.current++; abort.current?.abort(); client.current.dispose(); }, []);
  useEffect(() => () => { if (source) closeSource(source); }, [source]);

  const capture = async (s: MediaSource, time: number) => {
    if (!s.video) throw new Error("This file has no readable video.");
    const sink = new CanvasSink(s.video, { poolSize: 1 });
    const wrapped = await sink.getCanvas(time + await s.video.getFirstTimestamp());
    if (!wrapped) throw new Error("No frame could be read at that time. Choose another moment.");
    return { blob: await canvasBlob(wrapped.canvas, "image/png"), width: wrapped.canvas.width, height: wrapped.canvas.height, time };
  };
  const choose = async (files: File[]) => {
    if (!files[0]) return;
    const id = ++generation.current;
    invalidate(); setFrame(null); setSource(null); setBusy("Opening video…");
    let opened: MediaSource | null = null;
    try {
      if (files[0].size > 500_000_000) throw new Error("Use a video up to 500 MB. Compress or trim a copy first.");
      opened = await openSource("watermark", files[0], false);
      if (!opened.video) throw new Error("Choose a video with a readable picture track.");
      if (opened.duration > 300) throw new Error("Use a clip up to 5 minutes. Trim a copy first for longer videos.");
      if (files[0].size > 500_000_000) throw new Error("Use a video up to 500 MB. Compress or trim a copy first.");
      const first = await capture(opened, 0);
      if (id !== generation.current) { closeSource(opened); return; }
      setSource(opened); setFrame(first); setArea(DEFAULT_AREA); setDonor(DEFAULT_DONOR);
    } catch (e) { if (opened) closeSource(opened); if (id === generation.current) setError(e instanceof Error ? e.message : "The video could not be opened."); }
    finally { if (id === generation.current) setBusy(""); }
  };
  const captureCurrentFrame = async () => {
    if (!source) return;
    setBusy("Reading preview frame…"); invalidate();
    try { setFrame(await capture(source, Math.min(Math.max(0, video.current?.currentTime ?? 0), Math.max(0, source.duration - 0.05)))); }
    catch (e) { setError(e instanceof Error ? e.message : "The frame could not be read."); }
    finally { setBusy(""); }
  };
  const preview = async () => {
    if (!frame) return;
    invalidate(); setBusy("Preparing repair preview…");
    const ctrl = abort.current = new AbortController();
    const canvas = document.createElement("canvas"); canvas.width = frame.width; canvas.height = frame.height;
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(frame.blob);
      const context = canvas.getContext("2d"); if (!context) throw new Error("A drawing surface could not be created.");
      context.drawImage(bitmap, 0, 0); bitmap.close(); bitmap = null;
      await client.current.paint(context, canvas.width, canvas.height, area, method, donor, ctrl.signal);
      const blob = await canvasBlob(canvas, "image/png");
      if (!ctrl.signal.aborted) setAfter(blob);
    } catch (e) { setError(ctrl.signal.aborted ? "Cancelled." : e instanceof Error ? e.message : "The preview could not be created."); }
    finally { bitmap?.close(); canvas.width = canvas.height = 0; setBusy(""); abort.current = null; }
  };
  const run = async () => {
    if (!source || !after) return;
    setError(""); setResult(null); setNote(""); setBusy("Replacing the selected area in every frame…"); setProgress(0);
    const ctrl = abort.current = new AbortController();
    try {
      const output = await convert(source, container, { video: { forceTranscode: true, process: async (sample) => {
        if (ctrl.signal.aborted) throw new DOMException("Cancelled", "AbortError");
        // Own this frame before awaiting the worker; temporary sample canvas resources must not escape a microtask.
        const canvas = new OffscreenCanvas(sample.displayWidth, sample.displayHeight);
        const context = canvas.getContext("2d"); if (!context) throw new Error("The browser could not create a video drawing surface.");
        sample.draw(context, 0, 0, canvas.width, canvas.height);
        await client.current.paint(context, canvas.width, canvas.height, area, method, donor, ctrl.signal);
        return canvas;
      } } }, setProgress, ctrl.signal);
      if (!ctrl.signal.aborted) {
        setResult(new File([output.blob], `${source.name.replace(/\.[^.]+$/, "")}-cleaned.${container}`, { type: output.blob.type }));
        setNote(output.note);
      }
    } catch (e) { setError(ctrl.signal.aborted ? "Cancelled." : e instanceof Error ? e.message : "The video could not be saved."); }
    finally { setBusy(""); setProgress(null); abort.current = null; }
  };
  return <div className="space-y-4">
    <p className="text-sm text-muted-foreground">{tx("Replace a fixed watermark area throughout a video. Preview a still frame first, then export a new MP4 or WebM on this device. This estimates pixels; it cannot restore covered detail or track a moving watermark.")}</p>
    <p className="text-sm">{tx("Use only on videos you own or have permission to modify. Large or diagonal marks over moving detail often leave visible patches.")}</p>
    <FilePicker multiple={false} accept="video/*,.mp4,.mov,.webm,.mkv" label={tx("Choose a video")} disabled={!!busy} onFiles={(files) => void choose(files)} hint={tx("Up to 5 minutes, 500 MB and 4K. Short clips work best on phones. No upload or model download.")} />
    {source && <>
      <video ref={video} src={source.url} controls playsInline aria-label={tx("Original video")} className="mx-auto max-h-80 max-w-full rounded-xl bg-black" />
      <Button onClick={() => void captureCurrentFrame()} disabled={!!busy}>{tx("Use current frame")}</Button>
      <RepairControls area={area} onArea={(v) => { invalidate(); setArea(v); }} method={method} onMethod={(v) => { invalidate(); setMethod(v); }} donor={donor} onDonor={(v) => { invalidate(); setDonor(v); }} disabled={!!busy} />
      {frame && beforeUrl && <RepairArea src={beforeUrl} width={frame.width} height={frame.height} area={area} onArea={(v) => { invalidate(); setArea(v); }} donor={method === "patch" ? donor : undefined} disabled={!!busy} label={`Original frame at ${frame.time.toFixed(2)} seconds`} />}
      {afterUrl && beforeUrl && frame && <ComparePreview before={beforeUrl} after={afterUrl} width={frame.width} height={frame.height} label={tx("Before and after repair — preview frame")} />}
      <Field label={tx("Save as")}>{(p) => <select {...p} disabled={!!busy} className={inputClass} value={container} onChange={(e) => { setResult(null); setContainer(e.target.value as Container); }}><option value="mp4">{tx("MP4 (H.264)")}</option><option value="webm">WebM</option></select>}</Field>
      <p className="text-sm text-muted-foreground">{tx("The same area and method apply to every frame; a patch copies from that frame. Check several moments before exporting and review the whole result. Export re-encodes the picture and can take longer than the clip. Sound is kept when the browser supports it; any fallback is disclosed.")}</p>
      {container === "mp4" && <p className="text-sm text-muted-foreground">{tx("MP4 uses H.264 video. Sound uses AAC when this browser can encode it; otherwise it may use Opus, which some Apple apps and older players cannot play. The saved codecs are checked and shown after export.")}</p>}
      <div className="flex flex-wrap gap-2"><Button disabled={!!busy} onClick={() => void preview()}>{tx("Preview repair")}</Button><Button variant="primary" disabled={!!busy || !after} onClick={() => void run()}>{tx("Repair and save video")}</Button><Button disabled={!!busy} onClick={() => { invalidate(); setArea(DEFAULT_AREA); setDonor(DEFAULT_DONOR); setMethod("blend"); }}>{tx("Reset")}</Button><Button disabled={!!busy || (!after && !result)} onClick={invalidate}>{tx("Undo repair")}</Button><Button disabled={!!busy} onClick={() => downloadFile(source.file.name, source.file)}>{tx("Download original")}</Button>{busy && <Button disabled={!abort.current} onClick={() => abort.current?.abort()}>{tx("Cancel")}</Button>}</div>
      {busy && <progress aria-label={tx("Video repair progress")} max={1} value={progress ?? undefined} className="w-full" />}
    </>}
    <p role="status" className="text-sm text-muted-foreground">{tx(busy)}</p>{error && <p role="alert" className="font-medium text-destructive">{tx(error)}</p>}
    {result && resultUrl && <section aria-label={tx("Repair result")} className="space-y-3 rounded-2xl border bg-card p-4"><h2 className="font-semibold">{tx("Cleaned video")}</h2><video src={resultUrl} controls playsInline aria-label={tx("Cleaned video")} className="mx-auto max-h-80 max-w-full rounded-xl bg-black" />{note && <p className="text-sm">{note}</p>}<Button onClick={() => downloadFile(result.name, result)}>{tx("Download cleaned video")}</Button><SendTo files={[result]} /></section>}
  </div>;
}
