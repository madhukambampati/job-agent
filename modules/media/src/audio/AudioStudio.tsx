import { beginToolOperation } from "@platform/core";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Button, Field } from "@platform/ui";
import { FilePicker } from "@platform/image-tools/ui";
import {
  AudioError, changeSpeed, duration, EQ_BANDS, findSilences, normalize, peaks, reduceNoise, removeSilences, slice, type Audio, type Eq,
} from "./engine";
import {
  addClip, deleteRange, emptyProject, findClip, MAX_TRACKS, moveClip, moveClipToTrack, newId, newTrack, projectDuration, removeClip, render,
  splitAt, trimClip, updateClip, updateTrack, type Clip, type Project,
} from "./project";
import { AUDIO_ACCEPT, audioContext, baseName, decodeFile, download, exportAudio, extensionFor, formatTime, opusSupported, play, type ExportFormat } from "./browser";
import { useStreamRecorder } from "../record/useRecorder";
import { ConsentNote, MicSelect, MicrophoneStatus } from "../record/parts";

interface Source { name: string; audio: Audio }
const HISTORY = 100;
const ZOOMS = [10, 20, 40, 80, 160, 320];
const errText = (e: unknown) => (e instanceof AudioError ? e.message : "Something went wrong while processing the audio.");

function useHistory(initial: Project) {
  const [state, setState] = useState({ past: [] as Project[], present: initial, future: [] as Project[] });
  const commit = useCallback((next: Project | ((p: Project) => Project)) => {
    setState((s) => {
      const value = typeof next === "function" ? next(s.present) : next;
      if (value === s.present) return s;
      return { past: [...s.past, s.present].slice(-HISTORY), present: value, future: [] };
    });
  }, []);
  const undo = useCallback(() => setState((s) => (s.past.length ? { past: s.past.slice(0, -1), present: s.past.at(-1)!, future: [s.present, ...s.future] } : s)), []);
  const redo = useCallback(() => setState((s) => (s.future.length ? { past: [...s.past, s.present], present: s.future[0]!, future: s.future.slice(1) } : s)), []);
  return { project: state.present, commit, undo, redo, canUndo: state.past.length > 0, canRedo: state.future.length > 0 };
}

function Waveform({ audio, offset, length, width, height = 48 }: { audio: Audio; offset: number; length: number; width: number; height?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const w = Math.max(1, Math.min(4000, Math.round(width))), dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    c.width = w * dpr; c.height = height * dpr;
    const g = c.getContext("2d");
    if (!g) return;
    g.scale(dpr, dpr);
    g.clearRect(0, 0, w, height);
    g.fillStyle = getComputedStyle(c).color;
    const p = peaks(audio, w, offset, Math.min(duration(audio), offset + length)), mid = height / 2;
    p.forEach((b, x) => { const top = mid - b.max * mid, h = Math.max(1, (b.max - b.min) * mid); g.fillRect(x, top, 1, h); });
  }, [audio, offset, length, width, height]);
  return <canvas ref={ref} aria-hidden className="pointer-events-none block h-12 w-full text-primary/70" />;
}

export default function AudioStudio() {
  const uid = useId();
  const { project, commit, undo, redo, canUndo, canRedo } = useHistory(emptyProject());
  const [sources, setSources] = useState(() => new Map<string, Source>());
  const [selected, setSelected] = useState<string | null>(null);
  const [activeTrack, setActiveTrack] = useState<string>(project.tracks[0]!.id);
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [zoom, setZoom] = useState(40);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [format, setFormat] = useState<ExportFormat>("pcm16");
  const [canOpus, setCanOpus] = useState(false);
  const [range, setRange] = useState({ from: "", to: "" });
  const [speed, setSpeed] = useState(1.25);
  const stopRef = useRef<(() => void) | null>(null);
  const drag = useRef<{ id: string; mode: "move" | "start" | "end"; x0: number; start0: number; end0: number; moved: boolean } | null>(null);
  const [preview, showPreview] = useState<Project | null>(null);
  // The last move may not have rendered yet when the pointer is released, so the latest value is kept in a ref.
  const latest = useRef<Project | null>(null);
  const setPreview = (p: Project | null) => { latest.current = p; showPreview(p); };
  const shown = preview ?? project;
  const total = projectDuration(shown);
  const sel = selected ? findClip(shown, selected) : null;
  const audioMap = useMemo(() => new Map([...sources].map(([k, v]) => [k, v.audio])), [sources]);

  useEffect(() => { void opusSupported().then(setCanOpus); }, []);
  useEffect(() => () => stopRef.current?.(), []);
  useEffect(() => { if (!project.tracks.some((t) => t.id === activeTrack)) setActiveTrack(project.tracks[0]?.id ?? ""); }, [project, activeTrack]);
  useEffect(() => { if (selected && !findClip(project, selected)) setSelected(null); }, [project, selected]);

  const stopPlayback = useCallback(() => { stopRef.current?.(); stopRef.current = null; setPlaying(false); }, []);

  const addSource = useCallback((name: string, audio: Audio) => {
    const id = newId("s");
    setSources((m) => new Map(m).set(id, { name, audio }));
    return id;
  }, []);

  const addFiles = async (files: File[]) => {
    setError(""); setNotice("");
    let p = project, added = 0;
    for (const f of files) {
      setBusy(`Reading ${f.name}…`);
      try {
        const a = await decodeFile(f);
        const id = addSource(f.name, a);
        const track = p.tracks.find((t) => t.id === activeTrack) ?? p.tracks[0]!;
        p = addClip(p, track.id, id, duration(a));
        added++;
      } catch (e) { setError(errText(e)); }
    }
    setBusy("");
    if (added) { commit(p); setNotice(`${added} file${added > 1 ? "s" : ""} added to ${p.tracks.find((t) => t.id === activeTrack)?.name ?? "the track"}.`); }
  };

  const togglePlay = useCallback(() => {
    if (playing) { stopPlayback(); return; }
    if (!total) return;
    setError("");
    try {
      const from = playhead >= total - 0.01 ? 0 : playhead;
      const mix = render(project, audioMap, audioContext().sampleRate, [from, total]);
      stopRef.current = play(mix, 0, (t) => setPlayhead(from + t), () => { stopRef.current = null; setPlaying(false); });
      setPlaying(true);
    } catch (e) { setError(errText(e)); }
  }, [playing, total, playhead, project, audioMap, stopPlayback]);

  const edit = useCallback((fn: (p: Project) => Project) => {
    stopPlayback();
    try { commit(fn(project)); } catch (e) { setError(errText(e)); }
  }, [commit, stopPlayback, project]);

  const split = useCallback(() => {
    if (!sel) return;
    const t = playhead;
    if (t <= sel.clip.start || t >= sel.clip.start + sel.clip.duration) { setNotice("Move the playhead inside the selected clip to split it."); return; }
    edit((p) => splitAt(p, sel.clip.id, t));
  }, [sel, playhead, edit]);

  const duplicate = () => {
    if (!sel) return;
    edit((p) => ({ ...p, tracks: p.tracks.map((t) => (t.id === sel.track.id ? { ...t, clips: [...t.clips, { ...sel.clip, id: newId("c"), start: Math.max(...t.clips.map((c) => c.start + c.duration)) }] } : t)) }));
  };

  /** Replaces the selected clip's audio with a processed copy (the original source is kept for undo). */
  const process = async (label: string, fn: (a: Audio) => Audio) => {
    if (!sel) return;
    stopPlayback(); setError(""); setBusy(`${label}…`);
    await new Promise((r) => setTimeout(r, 20));
    try {
      const src = sources.get(sel.clip.sourceId)!;
      const out = fn(slice(src.audio, sel.clip.offset, sel.clip.offset + sel.clip.duration));
      const id = addSource(`${src.name} (${label.toLowerCase()})`, out);
      commit((p) => updateClip(p, sel.clip.id, { sourceId: id, offset: 0, duration: duration(out), fadeIn: Math.min(sel.clip.fadeIn, duration(out)), fadeOut: Math.min(sel.clip.fadeOut, duration(out)) }));
      setNotice(`${label} applied. Undo restores the original.`);
    } catch (e) { setError(errText(e)); }
    setBusy("");
  };

  const doExport = async () => {
    if (!total) return;
    const operation = beginToolOperation();
    stopPlayback(); setError(""); setBusy("Mixing…");
    await new Promise((r) => setTimeout(r, 20));
    try {
      const mix = render(project, audioMap, 48000);
      const kind = format === "opus" ? "Opus" : format === "mp3" ? "MP3" : "WAV";
      setBusy(kind === "WAV" ? "Writing WAV…" : `Encoding ${kind}…`);
      const blob = await exportAudio(mix, format, (f) => setBusy(`Encoding ${kind}… ${Math.round(f * 100)}%`));
      const first = sources.values().next().value as Source | undefined;
      download(blob, `${first ? baseName(first.name) : "audio"}-mix.${extensionFor(format)}`);
      if (blob.size && duration(mix) > 0) operation.success();
      else operation.failure();
      setNotice(`Exported ${formatTime(duration(mix))} as ${kind}.`);
    } catch (e) { operation.failure(); setError(errText(e)); }
    setBusy("");
  };

  // Keyboard shortcuts for the whole studio (ignored while typing in a field).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, select, textarea, [contenteditable=true]")) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); }
      else if (e.key === " " && !el.closest("button, a")) { e.preventDefault(); togglePlay(); }
      else if (e.key.toLowerCase() === "s" && !mod && sel) { e.preventDefault(); split(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo, togglePlay, split, sel]);

  const onClipKey = (e: ReactKeyboardEvent, c: Clip) => {
    const step = e.shiftKey ? 1 : 0.1;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); edit((p) => moveClip(p, c.id, c.start + (e.key === "ArrowLeft" ? -step : step))); }
    else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); edit((p) => removeClip(p, c.id)); }
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLElement>, c: Clip, mode: "move" | "start" | "end") => {
    if (e.button !== 0) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setSelected(c.id);
    drag.current = { id: c.id, mode, x0: e.clientX, start0: c.start, end0: c.start + c.duration, moved: false };
  };
  const onPointerMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dt = (e.clientX - d.x0) / zoom;
    if (Math.abs(e.clientX - d.x0) > 2) d.moved = true;
    if (!d.moved) return;
    const c = findClip(project, d.id);
    if (!c) return;
    const srcLen = duration(sources.get(c.clip.sourceId)!.audio);
    setPreview(d.mode === "move" ? moveClip(project, d.id, d.start0 + dt) : trimClip(project, d.id, d.mode, (d.mode === "start" ? d.start0 : d.end0) + dt, srcLen));
  };
  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.moved && latest.current) { stopPlayback(); commit(latest.current); }
    setPreview(null);
  };

  const seek = (e: ReactPointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setPlayhead(Math.max(0, (e.clientX - r.left + e.currentTarget.scrollLeft) / zoom));
  };

  const width = Math.max(600, (total + 10) * zoom);
  const empty = sources.size === 0;
  const fromN = Number(range.from), toN = Number(range.to);
  const rangeOk = range.from !== "" && range.to !== "" && fromN >= 0 && toN > fromN;

  return (
    <div className="space-y-5">
      <div className="grid gap-4 lg:grid-cols-2">
        <FilePicker accept={AUDIO_ACCEPT} label="Add audio files" hint="WAV, MP3, M4A, Ogg, Opus, FLAC or WebM. Each file becomes a clip on the selected track." onFiles={(f) => void addFiles(f)} disabled={!!busy} />
        <MicRecorder disabled={!!busy} onRecorded={async (blob) => {
          setBusy("Reading the recording…");
          try {
            const a = await decodeFile(blob);
            const id = addSource(`Recording ${new Date().toLocaleTimeString()}`, a);
            commit((p) => addClip(p, p.tracks.some((t) => t.id === activeTrack) ? activeTrack : p.tracks[0]!.id, id, duration(a)));
            setNotice("Recording added to the selected track.");
          } catch (e) { setError(errText(e)); }
          setBusy("");
        }} />
      </div>

      <div aria-live="polite" className="min-h-5 text-sm">
        {busy && <p className="text-muted-foreground">{busy}</p>}
        {!busy && error && <p role="alert" className="font-medium text-destructive">{error}</p>}
        {!busy && !error && notice && <p className="text-muted-foreground">{notice}</p>}
      </div>

      {/* Transport */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3" role="toolbar" aria-label="Playback and editing">
        <Button variant="primary" onClick={togglePlay} disabled={!total} aria-keyshortcuts="Space">{playing ? "Pause" : "Play"}</Button>
        <Button onClick={() => { stopPlayback(); setPlayhead(0); }} disabled={!total}>Back to start</Button>
        <span className="min-w-28 font-mono text-sm tabular-nums" aria-label="Playhead position">{formatTime(playhead)} / {formatTime(total)}</span>
        <span className="mx-1 h-6 w-px bg-border" aria-hidden />
        <Button onClick={undo} disabled={!canUndo} aria-keyshortcuts="Control+Z">Undo</Button>
        <Button onClick={redo} disabled={!canRedo} aria-keyshortcuts="Control+Shift+Z">Redo</Button>
        <span className="mx-1 h-6 w-px bg-border" aria-hidden />
        <Button onClick={() => { const t = newTrack(`Track ${project.tracks.length + 1}`); edit((p) => ({ ...p, tracks: [...p.tracks, t] })); setActiveTrack(t.id); }} disabled={project.tracks.length >= MAX_TRACKS}>Add track</Button>
        <label className="ml-auto flex items-center gap-2 text-sm">
          <span>Zoom</span>
          <input type="range" min={0} max={ZOOMS.length - 1} value={ZOOMS.indexOf(zoom)} onChange={(e) => setZoom(ZOOMS[Number(e.target.value)]!)} aria-valuetext={`${zoom} pixels per second`} />
        </label>
      </div>

      {/* Timeline */}
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="flex">
          <div className="w-36 shrink-0 border-r sm:w-48">
            <div className="h-7 border-b" />
            {shown.tracks.map((t) => (
              <TrackHeader key={t.id} name={t.name} active={t.id === activeTrack} mute={t.mute} solo={t.solo} gainDb={t.gainDb} pan={t.pan}
                onSelect={() => setActiveTrack(t.id)}
                onChange={(patch) => edit((p) => updateTrack(p, t.id, patch))}
                onRemove={project.tracks.length > 1 ? () => edit((p) => ({ ...p, tracks: p.tracks.filter((x) => x.id !== t.id) })) : undefined} />
            ))}
          </div>
          <div className="min-w-0 flex-1 overflow-x-auto" tabIndex={0} role="region" aria-label="Timeline">
            <div className="relative" style={{ width }} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
              <div className="relative h-7 cursor-pointer select-none border-b text-[10px] text-muted-foreground" onPointerDown={seek} aria-hidden>
                {Array.from({ length: Math.ceil(width / zoom / tick(zoom)) }, (_, i) => i * tick(zoom)).map((s) => (
                  <span key={s} className="absolute top-0 h-full border-l pl-1 pt-1" style={{ left: s * zoom }}>{formatTime(s).replace(/\.00$/, "")}</span>
                ))}
              </div>
              {shown.tracks.map((t) => (
                <div key={t.id} className={`relative h-28 border-b ${t.id === activeTrack ? "bg-accent/30" : ""} ${t.mute ? "opacity-50" : ""}`}
                  onPointerDown={(e) => { if (e.target === e.currentTarget) { setActiveTrack(t.id); setSelected(null); seek(e); } }}>
                  {t.clips.map((c) => {
                    const src = sources.get(c.sourceId);
                    if (!src) return null;
                    const isSel = c.id === selected;
                    return (
                      <div key={c.id} className={`absolute top-6 h-16 overflow-hidden rounded-md border bg-primary/10 ${isSel ? "border-primary ring-2 ring-primary" : "border-primary/40"}`}
                        style={{ left: c.start * zoom, width: Math.max(4, c.duration * zoom) }}>
                        <button type="button" className="absolute inset-0 cursor-grab touch-none text-left focus-visible:outline-2 focus-visible:outline-primary active:cursor-grabbing"
                          aria-label={`${src.name}, ${formatTime(c.start)} to ${formatTime(c.start + c.duration)} on ${t.name}`} aria-pressed={isSel}
                          onPointerDown={(e) => onPointerDown(e, c, "move")} onClick={() => setSelected(c.id)} onKeyDown={(e) => onClipKey(e, c)}>
                          <span className="block truncate px-1.5 pt-0.5 text-[11px] font-medium">{src.name}</span>
                          <Waveform audio={src.audio} offset={c.offset} length={c.duration} width={c.duration * zoom} />
                        </button>
                        <span aria-hidden className="absolute inset-y-0 left-0 w-2 cursor-ew-resize touch-none bg-primary/30 hover:bg-primary/60" onPointerDown={(e) => onPointerDown(e, c, "start")} />
                        <span aria-hidden className="absolute inset-y-0 right-0 w-2 cursor-ew-resize touch-none bg-primary/30 hover:bg-primary/60" onPointerDown={(e) => onPointerDown(e, c, "end")} />
                      </div>
                    );
                  })}
                </div>
              ))}
              <div aria-hidden className="pointer-events-none absolute inset-y-0 w-px bg-destructive" style={{ left: playhead * zoom }} />
            </div>
          </div>
        </div>
        {empty && <p className="border-t p-4 text-center text-sm text-muted-foreground">Add audio files or record from your microphone to start. Clips appear here.</p>}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Clip inspector */}
        <section className="space-y-3 rounded-xl border bg-card p-4" aria-labelledby={`${uid}-clip`}>
          <h2 id={`${uid}-clip`} className="font-semibold">Selected clip</h2>
          {!sel ? <p className="text-sm text-muted-foreground">Select a clip on the timeline to trim, fade, split or clean it up. Drag a clip to move it, or drag its edges to trim.</p> : (
            <>
              <p className="text-sm text-muted-foreground">{sources.get(sel.clip.sourceId)?.name} · starts {formatTime(sel.clip.start)} · {formatTime(sel.clip.duration)} long</p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <NumberField label="Start (s)" value={sel.clip.start} min={0} step={0.1} onCommit={(v) => edit((p) => moveClip(p, sel.clip.id, v))} />
                <NumberField label="Clip gain (dB)" value={sel.clip.gainDb} min={-30} max={12} step={0.5} onCommit={(v) => edit((p) => updateClip(p, sel.clip.id, { gainDb: v }))} />
                <NumberField label="Fade in (s)" value={sel.clip.fadeIn} min={0} max={sel.clip.duration} step={0.1} onCommit={(v) => edit((p) => updateClip(p, sel.clip.id, { fadeIn: v }))} />
                <NumberField label="Fade out (s)" value={sel.clip.fadeOut} min={0} max={sel.clip.duration} step={0.1} onCommit={(v) => edit((p) => updateClip(p, sel.clip.id, { fadeOut: v }))} />
              </div>
              <Field label="Track">
                {(f) => (
                  <select {...f} value={sel.track.id} onChange={(e) => edit((p) => moveClipToTrack(p, sel.clip.id, e.target.value))} className="w-full rounded-lg border bg-background px-3 py-2 text-sm">
                    {project.tracks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                )}
              </Field>
              <div className="flex flex-wrap gap-2">
                <Button onClick={split} aria-keyshortcuts="S">Split at playhead</Button>
                <Button onClick={duplicate}>Duplicate</Button>
                <Button onClick={() => edit((p) => removeClip(p, sel.clip.id))} aria-keyshortcuts="Delete">Delete clip</Button>
              </div>
              <h3 className="pt-2 text-sm font-semibold">Clean up and effects</h3>
              <div className="flex flex-wrap gap-2">
                <Button disabled={!!busy} onClick={() => void process("Normalize", (a) => normalize(a, -1))}>Normalize to −1 dB</Button>
                <Button disabled={!!busy} onClick={() => void process("Reduce noise", (a) => reduceNoise(a))}>Reduce background noise</Button>
                <Button disabled={!!busy} onClick={() => void process("Remove silences", (a) => {
                  const s = findSilences(a, -45, 0.8);
                  if (!s.length) throw new AudioError("No pauses longer than 0.8 seconds were found in this clip.");
                  return removeSilences(a, s, 0.3);
                })}>Shorten long pauses</Button>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <Field label="Speed" className="w-32">
                  {(f) => (
                    <select {...f} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="w-full rounded-lg border bg-background px-3 py-2 text-sm">
                      {[0.5, 0.75, 0.9, 1.1, 1.25, 1.5, 2].map((s) => <option key={s} value={s}>{s}×</option>)}
                    </select>
                  )}
                </Field>
                <Button disabled={!!busy} onClick={() => void process(`Speed ${speed}×`, (a) => changeSpeed(a, speed))}>Change speed</Button>
              </div>
              <p className="text-xs text-muted-foreground">Speed changes pitch too, like a tape. Noise reduction removes rumble and quietens hiss between words; it can't remove noise under speech.</p>
            </>
          )}
        </section>

        {/* Master and export */}
        <section className="space-y-3 rounded-xl border bg-card p-4" aria-labelledby={`${uid}-mix`}>
          <h2 id={`${uid}-mix`} className="font-semibold">Mix and export</h2>
          <fieldset className="grid grid-cols-3 gap-3">
            <legend className="mb-1 text-sm font-medium">Equaliser (whole mix)</legend>
            {(Object.keys(EQ_BANDS) as (keyof Eq)[]).map((band) => (
              <label key={band} className="space-y-1 text-xs">
                <span className="block text-muted-foreground">{band === "low" ? "Bass" : band === "mid" ? "Middle" : "Treble"} {project.eq[band] > 0 ? "+" : ""}{project.eq[band]} dB</span>
                <input type="range" min={-12} max={12} step={1} value={project.eq[band]} className="w-full"
                  onChange={(e) => edit((p) => ({ ...p, eq: { ...p.eq, [band]: Number(e.target.value) } }))} />
              </label>
            ))}
          </fieldset>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={project.normalize} onChange={(e) => edit((p) => ({ ...p, normalize: e.target.checked }))} />
            Normalize the final mix to −1 dB
          </label>
          <div className="flex flex-wrap items-end gap-2">
            <NumberField label="Delete from (s)" value={range.from === "" ? NaN : fromN} min={0} step={0.1} onCommit={(v) => setRange((r) => ({ ...r, from: String(v) }))} />
            <NumberField label="to (s)" value={range.to === "" ? NaN : toN} min={0} step={0.1} onCommit={(v) => setRange((r) => ({ ...r, to: String(v) }))} />
            <Button disabled={!rangeOk} onClick={() => { edit((p) => deleteRange(p, fromN, toN)); setNotice(`Removed ${formatTime(toN - fromN)} from every track and closed the gap.`); }}>Cut range from all tracks</Button>
          </div>
          <div className="flex flex-wrap items-end gap-2 border-t pt-3">
            <Field label="Format" className="w-full sm:w-80">
              {(f) => (
                <select {...f} value={format} onChange={(e) => setFormat(e.target.value as ExportFormat)} className="w-full rounded-lg border bg-background px-3 py-2 text-sm">
                  <option value="pcm16">WAV, 16-bit (most compatible)</option>
                  <option value="pcm24">WAV, 24-bit</option>
                  <option value="float32">WAV, 32-bit float</option>
                  <option value="mp3">MP3, 192 kbps (plays everywhere)</option>
                  <option value="opus" disabled={!canOpus}>Opus, 128 kbps (small){canOpus ? "" : " – not supported here"}</option>
                </select>
              )}
            </Field>
            <Button variant="primary" disabled={!total || !!busy} onClick={() => void doExport()}>Export mix</Button>
          </div>
          <p className="text-xs text-muted-foreground">Exports at 48 kHz stereo. MP3 and Opus files are much smaller than WAV. AAC export isn't available.</p>
        </section>
      </div>

      <details className="rounded-xl border bg-card p-4 text-sm">
        <summary className="cursor-pointer font-medium">Keyboard shortcuts</summary>
        <ul className="mt-2 grid gap-1 sm:grid-cols-2">
          <li><kbd>Space</kbd> play or pause</li>
          <li><kbd>S</kbd> split the selected clip at the playhead</li>
          <li><kbd>←</kbd> <kbd>→</kbd> move the focused clip by 0.1 s (with <kbd>Shift</kbd>: 1 s)</li>
          <li><kbd>Delete</kbd> remove the focused clip</li>
          <li><kbd>Ctrl</kbd>+<kbd>Z</kbd> undo, <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> redo</li>
        </ul>
      </details>
    </div>
  );
}

const tick = (zoom: number) => (zoom >= 160 ? 1 : zoom >= 40 ? 5 : zoom >= 20 ? 10 : 30);

function NumberField({ label, value, onCommit, min, max, step }: { label: string; value: number; onCommit: (v: number) => void; min?: number; max?: number; step?: number }) {
  const [text, setText] = useState(Number.isFinite(value) ? String(+value.toFixed(2)) : "");
  useEffect(() => { setText(Number.isFinite(value) ? String(+value.toFixed(2)) : ""); }, [value]);
  const commit = () => {
    const v = Number(text);
    if (text === "" || !Number.isFinite(v)) { setText(Number.isFinite(value) ? String(+value.toFixed(2)) : ""); return; }
    const c = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v));
    if (c !== value) onCommit(c);
    setText(String(+c.toFixed(2)));
  };
  return (
    <Field label={label} className="w-28">
      {(f) => <input {...f} type="number" inputMode="decimal" min={min} max={max} step={step} value={text} onChange={(e) => setText(e.target.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter") commit(); }} className="w-full rounded-lg border bg-background px-2 py-2 text-sm" />}
    </Field>
  );
}

function TrackHeader({ name, active, mute, solo, gainDb, pan, onSelect, onChange, onRemove }: {
  name: string; active: boolean; mute: boolean; solo: boolean; gainDb: number; pan: number;
  onSelect: () => void; onChange: (p: { mute?: boolean; solo?: boolean; gainDb?: number; pan?: number; name?: string }) => void; onRemove?: () => void;
}) {
  return (
    <div className={`flex h-28 flex-col justify-center gap-1 border-b px-2 ${active ? "bg-accent/50" : ""}`}>
      <div className="flex items-center gap-1 [&_button]:min-h-7 [&_button]:min-w-6">
        <button type="button" onClick={onSelect} aria-pressed={active} className="min-w-0 flex-1 truncate text-left text-xs font-semibold focus-visible:outline-2 focus-visible:outline-primary">{name}</button>
        <button type="button" onClick={() => onChange({ mute: !mute })} aria-pressed={mute} aria-label={`Mute ${name}`} className={`rounded px-1.5 text-[11px] font-bold ${mute ? "bg-destructive text-white" : "border"}`}>M</button>
        <button type="button" onClick={() => onChange({ solo: !solo })} aria-pressed={solo} aria-label={`Solo ${name}`} className={`rounded px-1.5 text-[11px] font-bold ${solo ? "bg-primary text-primary-foreground" : "border"}`}>S</button>
        {onRemove && <button type="button" onClick={onRemove} aria-label={`Remove ${name}`} className="rounded px-1 text-xs text-muted-foreground hover:text-destructive">✕</button>}
      </div>
      <label className="flex items-center gap-1 text-[10px] text-muted-foreground">
        <span className="w-6">Vol</span>
        <input type="range" min={-30} max={12} step={1} value={gainDb} onChange={(e) => onChange({ gainDb: Number(e.target.value) })} className="h-8 min-w-0 flex-1" aria-label={`${name} volume`} aria-valuetext={`${gainDb} dB`} />
      </label>
      <label className="flex items-center gap-1 text-[10px] text-muted-foreground">
        <span className="w-6">Pan</span>
        <input type="range" min={-1} max={1} step={0.1} value={pan} onChange={(e) => onChange({ pan: Number(e.target.value) })} className="h-8 min-w-0 flex-1" aria-label={`${name} pan`}
          aria-valuetext={pan === 0 ? "centre" : `${Math.round(Math.abs(pan) * 100)}% ${pan < 0 ? "left" : "right"}`} />
      </label>
    </div>
  );
}

function MicRecorder({ onRecorded, disabled }: { onRecorded: (b: Blob) => void | Promise<void>; disabled?: boolean }) {
  const r = useStreamRecorder("audio");
  const [mic, setMic] = useState("");
  const [open, setOpen] = useState(false);
  const id = useId();
  const recording = r.state === "starting" || r.state === "recording" || r.state === "paused";
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className="font-semibold">Record from your microphone</h2>
      {r.state === "unsupported" ? <p className="text-sm text-muted-foreground">This browser can't record audio.</p> : !open && !recording ? (
        <Button onClick={() => setOpen(true)} disabled={disabled}>Set up a recording</Button>
      ) : (
        <>
          {!recording && <ConsentNote what="microphone" />}
          <Field label="Microphone">{(f) => <MicSelect id={f.id} value={mic} onChange={setMic} disabled={recording} refreshKey={r.state} />}</Field>
          {recording && <MicrophoneStatus state={r.state} elapsed={r.elapsed} level={r.level} />}
          <div className="flex flex-wrap gap-2">
            {!recording ? (
              <>
                <Button variant="primary" disabled={disabled || r.state === "asking"} onClick={() => void r.startMicrophone(mic, (b) => {
                  if (b) { void onRecorded(b); setOpen(false); }
                })}>{r.state === "asking" ? "Waiting for permission…" : "Start recording"}</Button>
                <Button onClick={() => { r.cancelRequest(); setOpen(false); }}>Cancel</Button>
              </>
            ) : (
              <>
                <Button variant="primary" onClick={r.stop}>Stop and add to track</Button>
                {r.state === "paused" ? <Button onClick={r.resume}>Resume</Button> : <Button onClick={r.pause}>Pause</Button>}
              </>
            )}
          </div>
          {r.error && <p role="alert" className="text-sm font-medium text-destructive">{r.error}</p>}
        </>
      )}
    </section>
  );
}
