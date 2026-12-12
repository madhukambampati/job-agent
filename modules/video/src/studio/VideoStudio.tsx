import { useToolText } from "@platform/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CanvasSink } from "mediabunny";
import { Button } from "@platform/ui";
import { FilePicker } from "@platform/image-tools/ui";
import { AssetPanel } from "@platform/studios/assets";
import { download, formatTime } from "@platform/media/audio-browser";
import {
  addClip, ASPECTS, clipEnd, closeGaps, emptyProject, findClip, MAX_TRACKS, moveClip, newClip, newId, newTrack, projectDuration, readProject, removeClip,
  setSpeed, splitAt, trackEnd, updateClip, updateTrack, VideoError, type VClip, type VProject,
} from "../engine/project";
import { borderColour } from "../engine/chroma";
import { closeSource, memoryWarning, openSource, VIDEO_ACCEPT, type MediaSource } from "../browser/sources";
import { PreviewEngine } from "../browser/preview";
import { Timeline, clipLabel } from "./Timeline";
import { Inspector } from "./Inspector";
import { CaptionsPanel, ExportPanel, ProjectSettings } from "./Panels";

const HISTORY = 80;
const ZOOMS = [8, 15, 30, 60, 120, 240];
const RECOVERY_KEY = "video.recovery";
const RECOVERY_OPT = "video.recovery.on";
const QUICK_TASKS = [["Trim", "/trim-video"], ["Merge", "/merge-videos"], ["Crop", "/crop-video"], ["Compress", "/compress-video"], ["Rotate", "/rotate-video"], ["Mute", "/mute-video"], ["Convert", "/video-tools?task=convert"]] as const;
type Tab = "edit" | "captions" | "export" | "project";
interface SavedFile { app: "toolkit-video"; version: 1; project: VProject; sources: { id: string; name: string; size: number }[] }

const errText = (e: unknown) => (e instanceof VideoError ? e.message : e instanceof Error && e.message ? e.message : "Something went wrong.");

function useHistory(initial: VProject) {
  const [s, setS] = useState({ past: [] as VProject[], present: initial, future: [] as VProject[] });
  const commit = useCallback((next: VProject) => setS((h) => (next === h.present ? h : { past: [...h.past, h.present].slice(-HISTORY), present: next, future: [] })), []);
  const replace = useCallback((next: VProject) => setS({ past: [], present: next, future: [] }), []);
  const undo = useCallback(() => setS((h) => (h.past.length ? { past: h.past.slice(0, -1), present: h.past.at(-1)!, future: [h.present, ...h.future] } : h)), []);
  const redo = useCallback(() => setS((h) => (h.future.length ? { past: [...h.past, h.present], present: h.future[0]!, future: h.future.slice(1) } : h)), []);
  return { project: s.present, commit, replace, undo, redo, canUndo: s.past.length > 0, canRedo: s.future.length > 0 };
}

/** A library image as a File, so it goes through the same import as a picked picture. */
function assetFile(a: { name: string; dataUrl: string }): File {
  const [head, data] = a.dataUrl.split(",", 2) as [string, string];
  const type = /^data:([^;]+)/.exec(head)?.[1] ?? "image/png";
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  return new File([bytes], a.name, { type });
}

export default function VideoStudio({onFrame}:{onFrame?:(file:File)=>void} = {}) {
  const tx = useToolText();
  const { project, commit, replace, undo, redo, canUndo, canRedo } = useHistory(emptyProject());
  const [sources, setSources] = useState(() => new Map<string, MediaSource>());
  const [selected, setSelected] = useState<string | null>(null);
  const [activeTrack, setActiveTrack] = useState(project.tracks[0]!.id);
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [zoom, setZoom] = useState(30);
  const [tab, setTab] = useState<Tab>("edit");
  const [busy, setBusy] = useState("");
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState<SavedFile | null>(null);
  const [recoveryOn, setRecoveryOn] = useState(() => { try { return localStorage.getItem(RECOVERY_OPT) === "1"; } catch { return false; } });
  const [recovery, setRecovery] = useState<SavedFile | null>(() => {
    try { if (localStorage.getItem(RECOVERY_OPT) !== "1") return null; const r = localStorage.getItem(RECOVERY_KEY); return r ? (JSON.parse(r) as SavedFile) : null; } catch { return null; }
  });
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const engine = useRef<PreviewEngine | null>(null);
  const clock = useRef({ t0: 0, start: 0 });
  const live = useRef({ project, sources, playhead, playing });
  live.current = { project, sources, playhead, playing };

  const total = projectDuration(project);
  const sel = selected ? findClip(project, selected) : null;
  const aspect = ASPECTS[project.aspect];
  const previewSize = useMemo(() => {
    const long = 960, r = aspect.w / aspect.h;
    return r >= 1 ? { w: long, h: Math.round(long / r) } : { w: Math.round(long * r), h: long };
  }, [aspect]);

  // ---- preview
  const draw = useCallback(() => {
    const c = canvasRef.current, e = engine.current;
    if (!c || !e) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const { project: p, sources: s, playhead: t, playing: pl } = live.current;
    e.render(ctx, p, s, t, pl, c.width, c.height);
  }, []);
  useEffect(() => {
    engine.current = new PreviewEngine(hostRef.current!);
    engine.current.onNeedsRedraw = () => { if (!live.current.playing) requestAnimationFrame(draw); };
    return () => engine.current?.dispose();
  }, [draw]);
  useEffect(() => { if (!playing) draw(); }, [project, sources, playhead, playing, previewSize, draw]);
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = () => {
      const t = clock.current.start + (performance.now() - clock.current.t0) / 1000;
      const end = projectDuration(live.current.project);
      if (t >= end) { setPlaying(false); setPlayhead(end); engine.current?.pauseAll(); return; }
      live.current.playhead = t;
      setPlayhead(t);
      draw();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, draw]);
  useEffect(() => () => { for (const s of live.current.sources.values()) closeSource(s); }, []);

  const togglePlay = useCallback(() => {
    if (live.current.playing) { setPlaying(false); engine.current?.pauseAll(); return; }
    if (!projectDuration(live.current.project)) return;
    const from = live.current.playhead >= projectDuration(live.current.project) - 0.02 ? 0 : live.current.playhead;
    clock.current = { t0: performance.now(), start: from };
    setPlayhead(from);
    setPlaying(true);
  }, []);
  const stop = useCallback(() => { if (live.current.playing) { setPlaying(false); engine.current?.pauseAll(); } }, []);
  const seek = useCallback((t: number) => { stop(); setPlayhead(Math.max(0, t)); }, [stop]);

  // ---- edits
  const edit = useCallback((fn: (p: VProject) => VProject) => {
    if (exporting) return;
    stop();
    try { commit(fn(live.current.project)); setError(""); } catch (e) { setError(errText(e)); }
  }, [commit, stop, exporting]);
  const patchClip = (patch: Partial<VClip>) => sel && edit((p) => updateClip(p, sel.clip.id, patch));

  const placeSource = (p: VProject, s: MediaSource): VProject => {
    if (s.kind === "audio") {
      const t = p.tracks.find((x) => x.id === activeTrack && x.kind === "audio") ?? p.tracks.find((x) => x.kind === "audio")!;
      return addClip(p, t.id, newClip("audio", s.id, trackEnd(t), s.duration));
    }
    const t = p.tracks.find((x) => x.id === activeTrack && x.kind === "video") ?? p.tracks.find((x) => x.kind === "video")!;
    return addClip(p, t.id, newClip(s.kind === "image" ? "image" : "video", s.id, trackEnd(t), s.duration));
  };

  const importFiles = async (files: File[], ids?: Map<File, string>): Promise<Map<string, MediaSource>> => {
    setError(""); setNotice("");
    const warn = memoryWarning(files);
    const added = new Map<string, MediaSource>(), errors: string[] = [];
    for (const [i, f] of files.entries()) {
      setBusy(`Opening ${f.name} (${i + 1} of ${files.length})…`);
      try { const s = await openSource(ids?.get(f) ?? newId("s"), f); added.set(s.id, s); } catch (e) { errors.push(errText(e)); }
    }
    setBusy("");
    if (added.size) setSources((m) => new Map([...m, ...added]));
    setError(errors.join(" "));
    if (warn) setNotice(warn);
    return added;
  };

  const addFiles = async (files: File[]) => {
    const added = await importFiles(files);
    if (!added.size) return;
    let p = live.current.project;
    try { for (const s of added.values()) p = placeSource(p, s); commit(p); } catch (e) { setError(errText(e)); }
    setNotice((n) => [n, `Added ${added.size} file${added.size > 1 ? "s" : ""} to the timeline.`].filter(Boolean).join(" "));
  };

  const split = useCallback(() => {
    const { project: p, playhead: t } = live.current;
    const f = selected ? findClip(p, selected) : null;
    const target = f && t > f.clip.start && t < clipEnd(f.clip) ? f.clip : p.tracks.find((tr) => tr.id === activeTrack)?.clips.find((c) => t > c.start && t < clipEnd(c));
    if (!target) { setNotice("Move the playhead over a clip (or select one) to split it."); return; }
    edit((q) => splitAt(q, target.id, t));
  }, [selected, activeTrack, edit]);

  const remove = useCallback((id: string, ripple = false) => {
    const f = findClip(live.current.project, id);
    if (!f) return;
    edit((p) => { const q = removeClip(p, id); return ripple && f.track.id === p.tracks[0]!.id ? closeGaps(q, f.track.id) : q; });
    setSelected(null);
  }, [edit]);

  const duplicate = () => {
    if (!sel) return;
    const t = sel.track;
    edit((p) => addClip(p, t.id, { ...sel.clip, id: newId("c"), start: trackEnd(p.tracks.find((x) => x.id === t.id)!) }));
  };

  const addText = () => {
    const tr = project.tracks.slice(1).find((t) => t.kind === "video") ?? project.tracks.find((t) => t.kind === "video")!;
    const c = newClip("text", "", playhead, 3);
    edit((p) => addClip(p, tr.id, c));
    setSelected(c.id); setTab("edit");
  };
  const addCard = () => {
    const tr = project.tracks.find((t) => t.id === activeTrack && t.kind === "video") ?? project.tracks[0]!;
    const c = newClip("color", "", trackEnd(tr), 3);
    edit((p) => addClip(p, tr.id, c));
    setSelected(c.id); setTab("edit");
  };
  const addTrack = (kind: "video" | "audio") => {
    const n = project.tracks.filter((t) => t.kind === kind).length + 1;
    const t = newTrack(kind, kind === "video" ? `Overlay ${n - 1}` : `Audio ${n}`);
    // New video tracks go above existing video tracks (drawn on top); audio tracks at the end.
    edit((p) => {
      const lastVideo = p.tracks.map((x) => x.kind).lastIndexOf("video");
      const tracks = [...p.tracks];
      tracks.splice(kind === "video" ? lastVideo + 1 : tracks.length, 0, t);
      return { ...p, tracks };
    });
    setActiveTrack(t.id);
  };

  const pickKey = async () => {
    if (!sel) return;
    const s = sources.get(sel.clip.sourceId);
    if (!s) return;
    try {
      const c = new OffscreenCanvas(160, Math.max(1, Math.round((160 * s.height) / s.width)));
      const ctx = c.getContext("2d")!;
      if (s.image) ctx.drawImage(s.image, 0, 0, c.width, c.height);
      else if (s.video) {
        const t = Math.min(s.duration - 0.05, sel.clip.offset + Math.max(0, playhead - sel.clip.start) * sel.clip.speed);
        const f = await new CanvasSink(s.video, { width: c.width, height: c.height, fit: "fill" }).getCanvas(t + (await s.video.getFirstTimestamp()));
        if (f) ctx.drawImage(f.canvas, 0, 0);
      }
      const color = borderColour(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
      patchClip({ chroma: { ...(sel.clip.chroma ?? { tolerance: 0.3, softness: 0.1 }), color } });
    } catch { setError("The colour couldn't be read from this frame."); }
  };

  // ---- project files and recovery
  const saved = (): SavedFile => ({ app: "toolkit-video", version: 1, project, sources: [...sources.values()].map((s) => ({ id: s.id, name: s.name, size: s.file.size })) });
  useEffect(() => {
    if (!recoveryOn) return;
    const h = setTimeout(() => { try { localStorage.setItem(RECOVERY_KEY, JSON.stringify(saved())); } catch { /* storage full: recovery is best effort */ } }, 800);
    return () => clearTimeout(h);
  });
  const setRecoveryPref = (on: boolean) => {
    setRecoveryOn(on);
    try {
      if (on) localStorage.setItem(RECOVERY_OPT, "1");
      else { localStorage.removeItem(RECOVERY_OPT); localStorage.removeItem(RECOVERY_KEY); }
    } catch { /* ignore */ }
    setNotice(on ? "A recovery copy of the project (not your media files) will be kept in this browser." : "The recovery copy was deleted.");
  };

  const openProjectFile = async (f: File) => {
    try {
      if (f.size > 20_000_000) throw new VideoError("That project file is too large.");
      const raw = JSON.parse(await f.text()) as SavedFile;
      if (raw?.app !== "toolkit-video" || !Array.isArray(raw.sources)) throw new VideoError("This isn't a video project file from this site.");
      readProject(raw.project, new Set(raw.sources.map((s) => String(s.id)))); // validate now
      setPending({ ...raw, sources: raw.sources.slice(0, 200).map((s) => ({ id: String(s.id).slice(0, 64), name: String(s.name).slice(0, 300), size: Number(s.size) || 0 })) });
      setNotice("");
    } catch (e) { setError(e instanceof SyntaxError ? "That file isn't valid JSON." : errText(e)); }
  };

  const relink = async (files: File[]) => {
    if (!pending) return;
    const ids = new Map<File, string>(), unmatched: string[] = [];
    for (const f of files) {
      const m = pending.sources.find((s) => s.name === f.name && (s.size === f.size || !s.size)) ?? pending.sources.find((s) => s.name === f.name);
      if (m) ids.set(f, m.id); else unmatched.push(f.name);
    }
    for (const s of sources.values()) closeSource(s);
    setSources(new Map());
    const added = await importFiles([...ids.keys()], ids);
    const p = readProject(pending.project, new Set(added.keys()));
    replace(p); setSelected(null); setPlayhead(0); setActiveTrack(p.tracks[0]!.id);
    const missing = pending.sources.filter((s) => !added.has(s.id)).map((s) => s.name);
    setNotice(`Project opened.${missing.length ? ` Clips using ${missing.join(", ")} were left out because those files weren't chosen.` : ""}${unmatched.length ? ` Not in the project: ${unmatched.join(", ")}.` : ""}`);
    setPending(null); setRecovery(null);
  };

  // ---- keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (exporting || busy) return;
      const el = e.target as HTMLElement;
      if (el.closest("input, select, textarea, [contenteditable=true]")) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); stop(); if (e.shiftKey) redo(); else undo(); }
      else if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); stop(); redo(); }
      else if (e.key === " " && !el.closest("button, a, summary")) { e.preventDefault(); togglePlay(); }
      else if (e.key.toLowerCase() === "s" && !mod) { e.preventDefault(); split(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo, togglePlay, split, stop, exporting, busy]);

  const tabs: [Tab, string][] = [["edit", sel ? tx("Edit clip") : tx("Edit")], ["captions", `${tx("Captions")}${project.captions.length ? ` (${project.captions.length})` : ""}`], ["export", tx("Export")], ["project", tx("Project")]];

  return (
    <div className="space-y-4">
      {recovery && !pending && (
        <div role="status" className="flex flex-wrap items-center gap-2 rounded-xl border border-primary/40 bg-accent/50 p-3 text-sm">
          <span className="flex-1">{tx("A recovery copy of your last project is saved in this browser. Restore it? You'll choose its media files again.")}</span>
          <Button variant="primary" onClick={() => { setPending(recovery); setRecovery(null); }}>{tx("Restore")}</Button>
          <Button onClick={() => setRecovery(null)}>{tx("Not now")}</Button>
        </div>
      )}
      {pending && (
        <div className="space-y-2 rounded-xl border border-primary/40 bg-accent/40 p-4">
          <h2 className="font-semibold">{tx("Choose this project's media files")}</h2>
          <p className="text-sm">Project files don't contain your videos. Choose: {pending.sources.map((s) => s.name).join(", ") || "(no files)"}.</p>
          <div className="flex flex-wrap gap-2">
            <FilePicker accept={VIDEO_ACCEPT} label={tx("Choose media files")} onFiles={(f) => void relink(f)} disabled={!!busy} />
            <Button onClick={() => void relink([])}>{tx("Open without media")}</Button>
            <Button variant="ghost" onClick={() => setPending(null)}>{tx("Cancel")}</Button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-3">
          <div className="flex flex-col gap-3 md:flex-row">
            <div className="md:w-60 md:shrink-0">
              <FilePicker accept={VIDEO_ACCEPT} label={tx("Add media")} hint={tx("Video, audio or pictures. Nothing is uploaded.")} onFiles={(f) => void addFiles(f)} disabled={!!busy || exporting} />
              <details className="mt-2 rounded-lg border p-2 text-sm">
                <summary className="cursor-pointer font-medium">{tx("Shared asset library")}</summary>
                <AssetPanel compact pickLabel="Add to media" onPick={(asset) => void addFiles([assetFile(asset)])} />
              </details>
            </div>
            <div ref={hostRef} className={`relative flex min-w-0 flex-1 items-center justify-center rounded-xl border bg-neutral-900 p-2 ${!total ? "min-h-[26rem]" : ""}`}>
              {onFrame && sources.size>0 && total>0 && <Button className="absolute end-2 top-2 z-10" disabled={exporting || !!busy} onClick={()=>{
                stop();
                canvasRef.current?.toBlob(blob=>{
                  if(!blob?.size){setError(tx("Could not capture the frame."));return;}
                  onFrame(new File([blob],"thumbnail.png",{type:"image/png"}));
                },"image/png");
              }}>{tx("Use preview frame")}</Button>}
              <canvas ref={canvasRef} width={previewSize.w} height={previewSize.h} role="img" aria-label={tx("Preview at {time}", { time: formatTime(playhead) })}
                className="max-h-[52vh] max-w-full rounded bg-black" style={{ aspectRatio: `${previewSize.w} / ${previewSize.h}` }} />
              {!total && !sources.size && !busy && !pending && <section aria-label={tx("Quick Video Edit")} className="absolute inset-0 flex flex-col justify-center gap-3 rounded-xl bg-card p-4 text-center">
                <h2 className="font-semibold">{tx("One task or a full timeline?")}</h2>
                <p className="text-sm text-muted-foreground">{tx("Add media to use this advanced studio, or open a quick tool for a single task.")}</p>
                <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">{QUICK_TASKS.map(([name, href]) => <a key={href} href={href} className="inline-flex min-h-11 min-w-0 [overflow-wrap:anywhere] items-center justify-center rounded-lg border px-2 text-sm font-medium text-primary hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary">{tx(name)}</a>)}</div>
              </section>}
            </div>
          </div>

          {sources.size > 0 && (
            <ul className="flex gap-2 overflow-x-auto pb-1" aria-label={tx("Media")}>
              {[...sources.values()].map((s) => (
                <li key={s.id} className="w-36 shrink-0 rounded-lg border bg-card p-1.5 text-xs">
                  <div className="mb-1 grid h-16 place-items-center overflow-hidden rounded bg-muted">
                    {s.thumb ? <img src={s.thumb} alt="" className="h-full w-full object-cover" /> : <span aria-hidden>♪</span>}
                  </div>
                  <p className="truncate font-medium" title={s.name}>{s.name}</p>
                  <p className="text-muted-foreground">{s.kind === "image" ? `${s.width}×${s.height}` : formatTime(s.duration).replace(/\.\d+$/, "")}</p>
                  <button type="button" disabled={exporting || Boolean(busy)} className="mt-1 min-h-11 w-full rounded border px-1 py-0.5 hover:bg-muted disabled:opacity-50" onClick={() => edit((p) => placeSource(p, s))}>{tx("Add to timeline")}<span className="sr-only">: {s.name}</span></button>
                </li>
              ))}
            </ul>
          )}

          <div aria-live="polite" className="min-h-5 text-sm">
            {busy && <p className="text-muted-foreground">{tx(busy)}</p>}
            {!busy && error && <p role="alert" className="font-medium text-destructive">{tx(error)}</p>}
            {!busy && !error && notice && <p className="text-muted-foreground">{tx(notice)}</p>}
          </div>

          <fieldset disabled={exporting || Boolean(busy)} className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-2" role="toolbar" aria-label={tx("Playback and editing")}>
            <Button variant="primary" onClick={togglePlay} disabled={!total} aria-keyshortcuts="Space">{playing ? tx("Pause") : tx("Play")}</Button>
            <Button onClick={() => seek(0)} disabled={!total}>{tx("Start")}</Button>
            <span className="font-mono text-sm tabular-nums" aria-label={tx("Playhead position")}>{formatTime(playhead)} / {formatTime(total)}</span>
            <span className="h-6 w-px bg-border" aria-hidden />
            <Button onClick={split} aria-keyshortcuts="S">{tx("Split")}</Button>
            <Button onClick={() => sel && remove(sel.clip.id, true)} disabled={!sel}>{tx("Delete and close gap")}</Button>
            <Button onClick={() => { stop(); undo(); }} disabled={!canUndo} aria-keyshortcuts="Control+Z">{tx("Undo")}</Button>
            <Button onClick={() => { stop(); redo(); }} disabled={!canRedo} aria-keyshortcuts="Control+Shift+Z">{tx("Redo")}</Button>
            <span className="h-6 w-px bg-border" aria-hidden />
            <Button onClick={addText}>{tx("Add text")}</Button>
            <Button onClick={addCard}>{tx("Add colour card")}</Button>
            <Button onClick={() => addTrack("video")} disabled={project.tracks.length >= MAX_TRACKS}>{tx("Add overlay track")}</Button>
            <Button onClick={() => addTrack("audio")} disabled={project.tracks.length >= MAX_TRACKS}>{tx("Add audio track")}</Button>
            <label className="ms-auto flex items-center gap-2 text-sm">{tx("Zoom")}<input type="range" min={0} max={ZOOMS.length - 1} value={ZOOMS.indexOf(zoom)} onChange={(e) => setZoom(ZOOMS[Number(e.target.value)]!)} aria-valuetext={`${zoom} pixels per second`} />
            </label>
          </fieldset>

          {total > 0 && <label className="block text-sm">{tx("Select a timeline clip")}<select className="mt-1 min-h-11 w-full min-w-0 rounded-lg border bg-background px-3 py-2" disabled={exporting} value={selected ?? ""} onChange={e => { setSelected(e.target.value || null); if (e.target.value) setTab("edit"); }}><option value="">{tx("Choose a clip to edit")}</option>{project.tracks.map(t => <optgroup key={t.id} label={t.name}>{t.clips.map(c => <option key={c.id} value={c.id}>{clipLabel(c, sources)} · {formatTime(c.start)}–{formatTime(clipEnd(c))}</option>)}</optgroup>)}</select></label>}

          <Timeline disabled={exporting || Boolean(busy)} project={project} sources={sources} zoom={zoom} playhead={playhead} selected={selected} activeTrack={activeTrack}
            onSelect={(id) => { if (exporting) return; setSelected(id); if (id) setTab("edit"); }} onSeek={t => { if (!exporting) seek(t); }} onCommit={(p) => { if (!exporting) { stop(); commit(p); } }} onActiveTrack={setActiveTrack}
            onTrackChange={(id, patch) => edit((p) => updateTrack(p, id, patch))}
            onRemoveTrack={(id) => edit((p) => (p.tracks.filter((t) => t.kind === p.tracks.find((x) => x.id === id)?.kind).length > 1 ? { ...p, tracks: p.tracks.filter((t) => t.id !== id) } : p))}
            onKeyAction={(c, a, big) => (a === "delete" ? remove(c.id) : edit((p) => moveClip(p, c.id, c.start + (a === "left" ? -1 : 1) * (big ? 1 : 1 / p.fps))))} />
          {!total && !pending && <p className="text-center text-sm text-muted-foreground">{tx("Add media to start. Video and pictures go on the selected video track, audio on an audio track. Overlay tracks are drawn on top of the tracks below them.")}</p>}
        </div>

        <aside className="min-w-0 space-y-3 rounded-xl border bg-card p-3" aria-label={tx("Editing panel")}>
          <div role="tablist" aria-label={tx("Panels")} className="grid grid-cols-2 sm:grid-cols-4 gap-1 rounded-lg bg-muted p-1 text-xs font-medium">
            {tabs.map(([k, label]) => (
              <button key={k} type="button" role="tab" disabled={exporting} id={`vs-tab-${k}`} aria-selected={tab === k} aria-controls={`vs-panel-${k}`} onClick={() => setTab(k)}
                className={`min-h-11 rounded-md px-1 py-1.5 disabled:opacity-60 ${tab === k ? "bg-background shadow-sm" : "text-muted-foreground"}`}>{label}</button>
            ))}
          </div>
          <div role="tabpanel" id={`vs-panel-${tab}`} aria-labelledby={`vs-tab-${tab}`}>
            {tab === "edit" && (sel ? (
              <>
                <h2 className="mb-2 truncate text-sm font-semibold">{clipLabel(sel.clip, sources)}</h2>
                <Inspector clip={sel.clip} local={playhead - sel.clip.start} sourceLength={sources.get(sel.clip.sourceId)?.duration ?? 0} onPatch={patchClip}
                  onSpeed={(v) => edit((p) => setSpeed(p, sel.clip.id, v, sources.get(sel.clip.sourceId)?.duration ?? Infinity))}
                  onPickKey={() => void pickKey()} actions={{ split, duplicate, remove: () => remove(sel.clip.id) }} />
              </>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">{tx("Select a clip on the timeline to edit it. Drag clips to move them, drag their edges to trim.")}</p>
                <ProjectSettings project={project} onChange={(patch) => edit((p) => ({ ...p, ...patch }))} />
              </div>
            ))}
            {tab === "captions" && <CaptionsPanel project={project} playhead={playhead} onChange={(patch) => edit((p) => ({ ...p, ...patch }))} onSeek={seek} />}
            {tab === "export" && <ExportPanel project={project} sources={sources} onBusy={(b) => { setExporting(b); if (b) stop(); }} />}
            {tab === "project" && (
              <div className="space-y-3 text-sm">
                <ProjectSettings project={project} onChange={(patch) => edit((p) => ({ ...p, ...patch }))} />
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => download(new Blob([JSON.stringify(saved(), null, 1)], { type: "application/json" }), "video-project.json")}>{tx("Save project file")}</Button>
                  <label className="inline-flex cursor-pointer items-center rounded-lg border bg-card px-3 py-2 text-sm font-medium hover:bg-muted focus-within:outline-2 focus-within:outline-primary">
                    {tx("Open project file")}<input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void openProjectFile(f); }} />
                  </label>
                </div>
                <p className="text-xs text-muted-foreground">{tx("The project file holds your edits, text and captions, not the media. When you open it you choose the same files again.")}</p>
                <label className="flex items-start gap-2"><input type="checkbox" checked={recoveryOn} onChange={(e) => setRecoveryPref(e.target.checked)} className="mt-1" /> {tx("Keep a recovery copy of this project in this browser (edits only, never your media), so it can be restored if the page closes.")}</label>
                <Button variant="ghost" onClick={() => { if (window.confirm(tx("Start a new project? Unsaved edits will be lost."))) { for (const s of sources.values()) closeSource(s); setSources(new Map()); replace(emptyProject(project.aspect)); setSelected(null); setPlayhead(0); } }}>{tx("New project")}</Button>
              </div>
            )}
          </div>
        </aside>
      </div>

      <details className="rounded-xl border bg-card p-4 text-sm">
        <summary className="cursor-pointer font-medium">{tx("Keyboard shortcuts")}</summary>
        <ul className="mt-2 grid gap-1 sm:grid-cols-2">
          <li><kbd>{tx("Space")}</kbd> {tx("play or pause")}</li>
          <li><kbd>S</kbd> {tx("split at the playhead")}</li>
          <li><kbd>←</kbd> <kbd>→</kbd> {tx("move one frame, or one second with Shift")}</li>
          <li><kbd>{tx("Delete")}</kbd> {tx("remove the focused clip")}</li>
          <li><kbd>{"Ctrl"}</kbd>+<kbd>Z</kbd> {tx("Undo")}, <kbd>{"Ctrl"}</kbd>+<kbd>{"Shift"}</kbd>+<kbd>Z</kbd> {tx("Redo")}</li>
        </ul>
      </details>
    </div>
  );
}
