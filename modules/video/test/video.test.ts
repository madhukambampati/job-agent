import { describe, expect, it } from "vitest";
import {
  addClip, closeGaps, emptyProject, findClip, moveClipToTrack, newClip, outputSize, projectDuration, readProject, setKeyframe, setSpeed, splitAt,
  transformAt, trimClip, updateClip, VideoError, type VProject,
} from "../src/engine/project";
import { estimateBytes, filterString, fitSize, framePlan, frameOps, frameTimes, textState } from "../src/engine/timing";
import { formatTimestamp, parseSubtitles, parseTimestamp, shiftCaptions, toSrt, toVtt, wrapText } from "../src/engine/captions";
import { borderColour, chromaKey } from "../src/engine/chroma";
import { buildPalette, encodeGif, mapToPalette, readGif } from "../src/engine/gif";

const video = (p: VProject) => p.tracks[0]!.id;
const withClips = (...lengths: number[]) => {
  let p = emptyProject();
  let at = 0;
  for (const d of lengths) { p = addClip(p, video(p), newClip("video", "src", at, d)); at += d; }
  return p;
};

describe("project", () => {
  it("sizes outputs for each aspect with even dimensions", () => {
    expect(outputSize("16:9", 1080)).toEqual({ width: 1920, height: 1080 });
    expect(outputSize("9:16", 1080)).toEqual({ width: 1080, height: 1920 });
    expect(outputSize("1:1", 720)).toEqual({ width: 720, height: 720 });
    expect(outputSize("4:5", 1080)).toEqual({ width: 1080, height: 1350 });
    expect(outputSize("16:9", 480)).toEqual({ width: 854, height: 480 });
  });

  it("keeps audio and video on the right kinds of track", () => {
    const p = emptyProject();
    const audioTrack = p.tracks.find((t) => t.kind === "audio")!.id;
    expect(() => addClip(p, audioTrack, newClip("video", "s", 0, 1))).toThrow(VideoError);
    expect(() => addClip(p, video(p), newClip("audio", "s", 0, 1))).toThrow(VideoError);
    expect(addClip(p, audioTrack, newClip("audio", "s", 0, 1)).tracks.find((t) => t.id === audioTrack)!.clips).toHaveLength(1);
  });

  it("splits keeping the source position, and speed maps timeline to source", () => {
    let p = withClips(4);
    const id = p.tracks[0]!.clips[0]!.id;
    p = setSpeed(p, id, 2, 10);
    expect(p.tracks[0]!.clips[0]!.duration).toBeCloseTo(2); // 4 s of source at 2× takes 2 s
    p = splitAt(p, id, 0.5);
    const [a, b] = p.tracks[0]!.clips;
    expect([a!.duration, b!.start, b!.offset, b!.duration]).toEqual([0.5, 0.5, 1, 1.5]);
    expect(projectDuration(p)).toBeCloseTo(2);
    expect(() => setSpeed(p, a!.id, 5)).toThrow(VideoError);
  });

  it("trims media within the source but text freely", () => {
    let p = withClips(3);
    const id = p.tracks[0]!.clips[0]!.id;
    p = trimClip(p, id, "end", 10, 3.5);
    expect(p.tracks[0]!.clips[0]!.duration).toBeCloseTo(3.5);
    p = trimClip(p, id, "start", 1, 3.5);
    expect(p.tracks[0]!.clips[0]!).toMatchObject({ start: 1, offset: 1 });
    p = trimClip(p, id, "start", 0, 3.5); // can extend back to the source start
    expect(p.tracks[0]!.clips[0]!.offset).toBe(0);
    let q = emptyProject();
    q = addClip(q, q.tracks[0]!.id, newClip("text", "", 0, 2));
    q = trimClip(q, q.tracks[0]!.clips[0]!.id, "end", 30);
    expect(q.tracks[0]!.clips[0]!.duration).toBe(30);
  });

  it("closes gaps and moves clips only between tracks of the same kind", () => {
    let p = withClips(1, 2);
    p = updateClip(p, p.tracks[0]!.clips[1]!.id, { start: 5 });
    p = closeGaps(p, video(p));
    expect(p.tracks[0]!.clips.map((c) => c.start)).toEqual([0, 1]);
    const id = p.tracks[0]!.clips[0]!.id;
    expect(findClip(moveClipToTrack(p, id, p.tracks[1]!.id), id)!.track.id).toBe(p.tracks[1]!.id);
    expect(findClip(moveClipToTrack(p, id, p.tracks[2]!.id), id)!.track.id).toBe(p.tracks[0]!.id); // audio track refused
  });

  it("interpolates keyframes with easing and holds outside them", () => {
    const c = newClip("image", "s", 0, 4);
    c.keyframes = setKeyframe(c, 0, { x: 0, y: 0.5, scale: 1, rotation: 0, opacity: 0 });
    c.keyframes = setKeyframe(c, 2, { x: 1, y: 0.5, scale: 2, rotation: 90, opacity: 1 });
    expect(transformAt(c, 1)).toMatchObject({ x: 0.5, scale: 1.5, rotation: 45, opacity: 0.5 });
    expect(transformAt(c, 0.5).x).toBeLessThan(0.25); // eased: slow start
    expect(transformAt(c, 3)).toMatchObject({ x: 1, scale: 2 });
    c.keyframes = setKeyframe(c, 2.01, { x: 0.2, y: 0.5, scale: 1, rotation: 0, opacity: 1 }); // replaces the one at 2 s
    expect(c.keyframes).toHaveLength(2);
  });

  it("reads project files defensively", () => {
    const p = withClips(2);
    const raw = JSON.parse(JSON.stringify(p));
    raw.tracks[0].clips[0].transform.opacity = 7;
    raw.tracks[0].clips[0].text = { content: "<script>", color: "javascript:alert(1)" };
    raw.tracks[0].clips.push({ kind: "video", sourceId: "missing", duration: 1 });
    raw.background = "url(http://x)";
    const r = readProject(raw, new Set(["src"]));
    expect(r.tracks[0]!.clips).toHaveLength(1);
    expect(r.tracks[0]!.clips[0]!.transform.opacity).toBe(1);
    expect(r.tracks[0]!.clips[0]!.text!.color).toBe("#ffffff");
    expect(r.background).toBe("#000000");
    expect(() => readProject({ hello: 1 }, new Set())).toThrow(VideoError);
  });
});

describe("timing", () => {
  it("draws clips in track order and maps speed to source time", () => {
    let p = withClips(2, 2);
    p = addClip(p, p.tracks[1]!.id, newClip("text", "", 1, 2));
    p = setSpeed(p, p.tracks[0]!.clips[1]!.id, 0.5, 10);
    const ops = frameOps(p, 2.5);
    expect(ops.map((o) => o.clip.kind)).toEqual(["video", "text"]);
    expect(ops[0]!.sourceTime).toBeCloseTo(0.25);
    expect(frameOps(p, 3.5)).toHaveLength(1); // text ended at 3 s
  });

  it("cross-dissolve draws the outgoing clip under the incoming one", () => {
    let p = withClips(2, 2);
    p = updateClip(p, p.tracks[0]!.clips[1]!.id, { transition: { type: "crossfade", duration: 1 } });
    const ops = frameOps(p, 2.5, () => 2.2);
    expect(ops).toHaveLength(2);
    expect(ops[0]!.clip.id).toBe(p.tracks[0]!.clips[0]!.id);
    expect(ops[0]!.sourceTime).toBeCloseTo(2.2 - 1e-3); // frozen at the source end
    expect(ops[1]!.alpha).toBeCloseTo(0.5);
    p = updateClip(p, p.tracks[0]!.clips[1]!.id, { transition: { type: "slide", duration: 1 } });
    const s = frameOps(p, 2.5);
    expect(s[0]!.shiftX).toBeLessThan(0);
    expect(s[1]!.shiftX).toBeGreaterThan(0);
    p = updateClip(p, p.tracks[0]!.clips[1]!.id, { transition: { type: "fade", duration: 1 } });
    expect(frameOps(p, 2.5)).toHaveLength(1);
  });

  it("text animations start hidden and end shown", () => {
    const c = newClip("text", "", 0, 4, {});
    c.text = { ...c.text!, content: "Hello", animation: "typewriter" };
    expect(textState(c, 0)!.chars).toBe(0);
    expect(textState(c, 2.4)!.chars).toBe(5);
    c.text.animation = "fade";
    expect(textState(c, 0)!.alpha).toBe(0);
    expect(textState(c, 2)!.alpha).toBe(1);
    expect(textState(c, 4)!.alpha).toBe(0);
    c.text.animation = "slide-up";
    expect(textState(c, 0)!.dy).toBeGreaterThan(0);
  });

  it("plans one forward pass of source times per clip", () => {
    let p = withClips(1, 1);
    p = updateClip(p, p.tracks[0]!.clips[1]!.id, { transition: { type: "crossfade", duration: 0.5 } });
    const plan = framePlan(p, 10);
    expect(plan.times).toHaveLength(20);
    const first = plan.perClip.get(p.tracks[0]!.clips[0]!.id)!;
    expect(first).toHaveLength(15); // its own 10 frames plus 5 under the transition
    expect(first.every((t, i) => i === 0 || t >= first[i - 1]!)).toBe(true);
    expect(frameTimes(1, 30)).toHaveLength(30);
  });

  it("builds filter strings and fits frames", () => {
    expect(filterString({ brightness: 1, contrast: 1, saturation: 1, hue: 0, blur: 0, grayscale: 0, sepia: 0 })).toBe("none");
    expect(filterString({ brightness: 1.2, contrast: 1, saturation: 0.5, hue: 10, blur: 4, grayscale: 0, sepia: 0 }, 0.5)).toBe("brightness(1.2) saturate(0.5) hue-rotate(10deg) blur(2px)");
    expect(fitSize(1920, 1080, 1080, 1920, "contain")).toEqual({ w: 1080, h: 607.5 });
    expect(fitSize(1920, 1080, 1080, 1920, "cover").h).toBe(1920);
    expect(estimateBytes(1920, 1080, 30, 60)).toBeGreaterThan(40e6);
  });
});

describe("captions", () => {
  it("formats and parses timestamps", () => {
    expect(formatTimestamp(3723.456, ",")).toBe("01:02:03,456");
    expect(parseTimestamp("01:02:03,456")).toBeCloseTo(3723.456);
    expect(parseTimestamp("02:03.5")).toBeCloseTo(123.5);
    expect(parseTimestamp("1:75")).toBeNaN();
  });

  it("round-trips SRT and VTT, removing tags and skipping bad cues", () => {
    const srt = "1\r\n00:00:01,000 --> 00:00:02,500\r\n<i>Hello</i> there\r\n\r\n2\r\n00:00:05,000 --> 00:00:04,000\r\nBackwards\r\n\r\n3\r\n00:00:03,000 --> 00:00:04,000 align:start\r\nTwo\nlines\r\n";
    const { captions, skipped } = parseSubtitles(srt);
    expect(skipped).toBe(1);
    expect(captions.map((c) => [c.start, c.end, c.text])).toEqual([[1, 2.5, "Hello there"], [3, 4, "Two\nlines"]]);
    expect(parseSubtitles(toVtt(captions)).captions.map((c) => c.text)).toEqual(["Hello there", "Two\nlines"]);
    expect(toSrt(captions)).toContain("00:00:01,000 --> 00:00:02,500");
    expect(toVtt([{ id: "x", start: 0, end: 1, text: "a --> b\n\n\nc" }])).toContain("a -> b\nc");
    expect(() => parseSubtitles("just words")).toThrow();
  });

  it("shifts and wraps", () => {
    expect(shiftCaptions([{ id: "a", start: 0.5, end: 1, text: "x" }, { id: "b", start: 2, end: 3, text: "y" }], -1).map((c) => [c.start, c.end])).toEqual([[1, 2]]);
    expect(wrapText("the quick brown fox jumps", 10)).toEqual(["the quick", "brown fox", "jumps"]);
  });
});

describe("green screen", () => {
  it("keys the backdrop (including shadowed green) and keeps the subject", () => {
    const px = new Uint8ClampedArray([0, 255, 0, 255, 0, 120, 0, 255, 220, 180, 150, 255, 30, 200, 40, 255, 0, 0, 0, 255, 255, 255, 255, 255, 90, 90, 90, 255]);
    chromaKey(px, { color: [0, 255, 0], tolerance: 0.3, softness: 0.1 });
    expect(px[3]).toBe(0); // bright green
    expect(px[7]).toBe(0); // dark green (shadow)
    expect(px[11]).toBe(255); // skin tone kept
    expect([px[8], px[9], px[10]]).toEqual([220, 180, 150]);
    expect(px[15]).toBe(0); // greenish backdrop variation
    expect([px[19], px[23], px[27]]).toEqual([255, 255, 255]); // black, white and grey are kept
  });

  it("finds the backdrop colour from the border", () => {
    const w = 50, h = 50, d = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) { const x = i % w, y = Math.floor(i / w); d.set(x > 10 && x < 40 && y > 10 && y < 40 ? [200, 100, 50, 255] : [10, 240, 20, 255], i * 4); }
    expect(borderColour(d, w, h)).toEqual([10, 240, 20]);
  });
});

describe("GIF", () => {
  it("encodes frames that decode back to the same palette indices", () => {
    const w = 40, h = 30, frames = [0, 1, 2].map((f) => {
      const d = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < w * h; i++) d.set([(i * 3 + f * 50) & 255, (i * 7) & 255, f * 80, 255], i * 4);
      return { rgba: d, delayCs: 8 };
    });
    const pal = buildPalette(frames.map((f) => f.rgba));
    const bytes = encodeGif(w, h, frames, pal);
    const g = readGif(bytes);
    expect([g.width, g.height, g.frames, g.loop]).toEqual([w, h, 3, true]);
    expect(g.delays).toEqual([8, 8, 8]);
    expect([...g.firstFrame]).toEqual([...mapToPalette(frames[0]!.rgba, pal)]);
  });

  it("handles flat images and long runs past the 4096-code table", () => {
    const w = 300, h = 200, d = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) d.set([(i * 13) & 255, (i * 31) & 255, (i * 7) & 255, 255], i * 4);
    const g = readGif(encodeGif(w, h, [{ rgba: d, delayCs: 10 }]));
    expect(g.firstFrame).toHaveLength(w * h);
    const pal = g.palette;
    expect(pal.length / 3).toBeLessThanOrEqual(256);
    const flat = readGif(encodeGif(4, 4, [{ rgba: new Uint8ClampedArray(64).fill(255), delayCs: 1 }]));
    expect(new Set(flat.firstFrame).size).toBe(1);
  });
});
