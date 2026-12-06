import { CanvasSink, type WrappedCanvas } from "mediabunny";
import { dbToGain } from "@platform/media/audio-engine";
import { clipEnd, type VClip, type VProject } from "../engine/project";
import { frameOps, sourceTimeAt, type DrawOp } from "../engine/timing";
import { drawFrame, type FrameImage } from "./draw";
import type { MediaSource } from "./sources";

interface Player { el: HTMLVideoElement | HTMLAudioElement; sourceId: string; ready: boolean; failed: boolean }

/**
 * Live preview. Each media clip gets its own hidden <video>/<audio> element that is kept in step with
 * the timeline (seeked when it drifts); frames are drawn with the same drawFrame used for export. If
 * the browser can't play a file in an element, frames come from the decoder instead (slower).
 */
export class PreviewEngine {
  private players = new Map<string, Player>();
  private fallback = new Map<string, { sink: CanvasSink; last: WrappedCanvas | null; pending: boolean; want: number }>();
  private host: HTMLElement;
  onNeedsRedraw: () => void = () => {};

  constructor(host: HTMLElement) { this.host = host; }

  private player(clip: VClip, s: MediaSource): Player {
    let pl = this.players.get(clip.id);
    if (pl && pl.sourceId !== s.id) { this.drop(clip.id); pl = undefined; }
    if (!pl) {
      const el = document.createElement(s.kind === "video" ? "video" : "audio");
      el.src = s.url;
      el.preload = "auto";
      if (el instanceof HTMLVideoElement) { el.playsInline = true; el.muted = true; }
      el.setAttribute("aria-hidden", "true");
      el.style.cssText = "position:absolute;width:1px;height:1px;opacity:0;pointer-events:none";
      const p: Player = { el, sourceId: s.id, ready: false, failed: false };
      el.addEventListener("loadeddata", () => { p.ready = true; this.onNeedsRedraw(); });
      el.addEventListener("seeked", () => this.onNeedsRedraw());
      el.addEventListener("error", () => { p.failed = true; this.onNeedsRedraw(); });
      this.host.append(el);
      this.players.set(clip.id, (pl = p));
    }
    return pl;
  }

  private drop(id: string) {
    const p = this.players.get(id);
    if (!p) return;
    p.el.pause(); p.el.removeAttribute("src"); p.el.load(); p.el.remove();
    this.players.delete(id);
  }

  /** Frame from the decoder for sources the browser can't play directly. */
  private decoded(s: MediaSource, time: number): FrameImage | null {
    if (!s.video) return null;
    let f = this.fallback.get(s.id);
    if (!f) { f = { sink: new CanvasSink(s.video, { width: Math.min(960, s.width), poolSize: 2 }), last: null, pending: false, want: -1 }; this.fallback.set(s.id, f); }
    f.want = time;
    if (!f.pending && (!f.last || Math.abs(f.last.timestamp - time) > 0.04)) {
      f.pending = true;
      const entry = f;
      void s.video.getFirstTimestamp().then((first) => entry.sink.getCanvas(time + first)).then((c) => { entry.last = c; }).catch(() => {}).finally(() => { entry.pending = false; this.onNeedsRedraw(); });
    }
    return f.last ? { source: f.last.canvas, width: f.last.canvas.width, height: f.last.canvas.height } : null;
  }

  /** Brings players in line with time `t` and draws the frame. */
  render(ctx: CanvasRenderingContext2D, p: VProject, sources: Map<string, MediaSource>, t: number, playing: boolean, W: number, H: number) {
    const lengthOf = (id: string) => sources.get(id)?.duration ?? Infinity;
    const ops = frameOps(p, t, lengthOf);
    const active = new Set<string>();
    const images = new Map<DrawOp, FrameImage>();
    for (const op of ops) {
      const c = op.clip;
      if (c.kind === "image") { const s = sources.get(c.sourceId); if (s?.image) images.set(op, { source: s.image, width: s.image.width, height: s.image.height }); continue; }
      if (c.kind !== "video") continue;
      const s = sources.get(c.sourceId);
      if (!s) continue;
      const pl = this.player(c, s);
      active.add(c.id);
      if (pl.failed) { const d = this.decoded(s, op.sourceTime); if (d) images.set(op, d); continue; }
      this.sync(pl, c, op.sourceTime, playing && t < clipEnd(c), this.audible(p, c));
      const v = pl.el as HTMLVideoElement;
      if (pl.ready && v.videoWidth) images.set(op, { source: v, width: v.videoWidth, height: v.videoHeight });
    }
    // Audio-only clips: play while the playhead is over them.
    for (const track of p.tracks) {
      if (track.kind !== "audio") continue;
      for (const c of track.clips) {
        if (t < c.start || t >= clipEnd(c)) continue;
        const s = sources.get(c.sourceId);
        if (!s) continue;
        const pl = this.player(c, s);
        active.add(c.id);
        this.sync(pl, c, sourceTimeAt(c, t, s.duration), playing, !track.mute && !c.muted);
      }
    }
    for (const [id, pl] of this.players) if (!active.has(id)) { if (!pl.el.paused) pl.el.pause(); if (!p.tracks.some((tr) => tr.clips.some((c) => c.id === id))) this.drop(id); }
    drawFrame(ctx, p, ops, t, W, H, (op) => images.get(op) ?? null);
  }

  private audible(p: VProject, c: VClip) {
    const track = p.tracks.find((t) => t.clips.some((x) => x.id === c.id));
    return !!track && !track.mute && !c.muted;
  }

  private sync(pl: Player, c: VClip, sourceTime: number, playing: boolean, audible: boolean) {
    const el = pl.el;
    el.muted = !audible || !playing;
    el.volume = Math.min(1, dbToGain(c.volumeDb)); // the preview can't play louder than 100%; the export can
    if (el.playbackRate !== c.speed) el.playbackRate = c.speed;
    if (playing) {
      if (Math.abs(el.currentTime - sourceTime) > 0.3) el.currentTime = sourceTime;
      if (el.paused) void el.play().catch(() => {});
    } else {
      if (!el.paused) el.pause();
      if (Math.abs(el.currentTime - sourceTime) > 0.02 && !el.seeking) el.currentTime = sourceTime;
    }
  }

  pauseAll() { for (const p of this.players.values()) p.el.pause(); }
  dispose() { for (const id of [...this.players.keys()]) this.drop(id); this.fallback.clear(); }
}
