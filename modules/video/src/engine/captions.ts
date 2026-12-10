import { newId, VideoError, type Caption } from "./project";

const pad = (n: number, w = 2) => String(n).padStart(w, "0");

export function formatTimestamp(t: number, sep: "," | "."): string {
  const ms = Math.max(0, Math.round(t * 1000));
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000);
  return `${pad(h)}:${pad(m)}:${pad(s)}${sep}${pad(ms % 1000, 3)}`;
}

/** Parses "HH:MM:SS,mmm", "MM:SS.mmm" or "SS.mmm". Returns NaN when invalid. */
export function parseTimestamp(s: string): number {
  const m = /^\s*(?:(\d+):)?(?:(\d{1,2}):)?(\d{1,2})(?:[.,](\d{1,3}))?\s*$/.exec(s);
  if (!m) return NaN;
  const [, a, b, sec, frac] = m;
  const h = b !== undefined ? Number(a) : 0, min = b !== undefined ? Number(b) : a !== undefined ? Number(a) : 0;
  if (Number(sec) >= 60 || min >= 60) return NaN;
  return h * 3600 + min * 60 + Number(sec) + (frac ? Number(frac.padEnd(3, "0")) / 1000 : 0);
}

const sorted = (c: Caption[]) => [...c].sort((a, b) => a.start - b.start);
const clean = (t: string) => t.replace(/\r/g, "").trim();

export function toSrt(caps: Caption[]): string {
  return sorted(caps).map((c, i) => `${i + 1}\n${formatTimestamp(c.start, ",")} --> ${formatTimestamp(c.end, ",")}\n${clean(c.text)}\n`).join("\n");
}

export function toVtt(caps: Caption[]): string {
  // "-->" can't appear in cue text; a blank line would end the cue.
  return `WEBVTT\n\n${sorted(caps).map((c) => `${formatTimestamp(c.start, ".")} --> ${formatTimestamp(c.end, ".")}\n${clean(c.text).replace(/-->/g, "->").replace(/\n{2,}/g, "\n")}\n`).join("\n")}`;
}

/** Reads SRT or WebVTT. Styling tags are removed; cues with bad times are skipped and counted. */
export function parseSubtitles(text: string): { captions: Caption[]; skipped: number } {
  const body = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (body.length > 5_000_000) throw new VideoError("That subtitle file is too large.");
  const blocks = body.split(/\n{2,}/);
  const captions: Caption[] = [];
  let skipped = 0;
  for (const block of blocks) {
    const lines = block.split("\n").filter((l, i) => i > 0 || l.trim() !== "");
    const at = lines.findIndex((l) => l.includes("-->"));
    if (at < 0) continue; // WEBVTT header, NOTE, STYLE, numbers alone
    const [a, rest] = lines[at]!.split("-->");
    const start = parseTimestamp(a ?? ""), end = parseTimestamp((rest ?? "").trim().split(/\s+/)[0] ?? "");
    const words = lines.slice(at + 1).join("\n").replace(/<[^>]*>/g, "").replace(/\{\\[^}]*\}/g, "").trim();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) { skipped++; continue; }
    if (words) captions.push({ id: newId("cap"), start, end, text: words.slice(0, 500) });
  }
  if (!captions.length && skipped === 0) throw new VideoError("No subtitles were found. Choose an .srt or .vtt file.");
  return { captions: sorted(captions).slice(0, 2000), skipped };
}

/** Shifts all captions by `delta` seconds (negative = earlier), dropping any that end before zero. */
export function shiftCaptions(caps: Caption[], delta: number): Caption[] {
  return caps.map((c) => ({ ...c, start: Math.max(0, c.start + delta), end: c.end + delta })).filter((c) => c.end > 0.05 && c.end > c.start);
}

/** Splits text into lines that fit `maxChars` (by words; long words are kept whole). */
export function wrapText(text: string, maxChars: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const w of para.split(/\s+/).filter(Boolean)) {
      if (line && line.length + 1 + w.length > maxChars) { out.push(line); line = w; } else line = line ? `${line} ${w}` : w;
    }
    out.push(line);
  }
  return out;
}
