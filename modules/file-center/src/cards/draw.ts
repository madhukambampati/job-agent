/** Our own invitation designs, drawn on a canvas so that every script is shaped by the browser. */
import { CARD_NOTICE } from "../notice";

type Ctx = CanvasRenderingContext2D;
export const SERIF = 'Georgia, "Noto Serif Telugu", "Noto Serif Devanagari", "Noto Serif", "Tiro Telugu", serif';
export const SANS = 'system-ui, "Noto Sans Telugu", "Noto Sans Devanagari", "Nirmala UI", Arial, sans-serif';
export interface TextStyle { size: number; min?: number; bold?: boolean; italic?: boolean; font?: string; colour?: string; align?: CanvasTextAlign; lines?: number; leading?: number }

function wrap(c: Ctx, text: string, width: number): string[] {
  return text.split("\n").flatMap(p => { const out: string[] = []; let line = ""; for (const w of p.split(/\s+/)) { const next = line ? `${line} ${w}` : w; if (line && c.measureText(next).width > width) { out.push(line); line = w; } else line = next; } return [...out, line]; });
}
/** Writes text from `y` down, made smaller until it fits. Returns the bottom. */
export function write(c: Ctx, text: string, x: number, y: number, width: number, s: TextStyle): number {
  if (!text.trim()) return y;
  let size = s.size, lines: string[] = [];
  const max = s.lines ?? 1, min = s.min ?? s.size * 0.4;
  for (; ; size *= 0.94) {
    c.font = `${s.italic ? "italic " : ""}${s.bold ? "700" : "400"} ${size}px ${s.font ?? SANS}`;
    lines = wrap(c, text.trim(), width);
    if ((lines.length <= Math.max(max, text.trim().split("\n").length) && lines.every(l => c.measureText(l).width <= width)) || size <= min) break;
  }
  c.fillStyle = s.colour ?? "#222222"; c.textAlign = s.align ?? "center"; c.textBaseline = "alphabetic";
  const step = size * (s.leading ?? 1.35);
  lines.forEach((l, i) => c.fillText(l, x, y + size + i * step, width));
  return y + size + (lines.length - 1) * step + size * 0.35;
}
const line = (c: Ctx, x1: number, y1: number, x2: number, y2: number, colour: string, w: number) => { c.strokeStyle = colour; c.lineWidth = w; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };
const box = (c: Ctx, m: number, w: number, h: number, colour: string, t: number) => { c.strokeStyle = colour; c.lineWidth = t; c.strokeRect(m, m, w - 2 * m, h - 2 * m); };
/** A flower of simple petals. */
function flower(c: Ctx, x: number, y: number, r: number, petals: number, colour: string, middle: string) {
  c.save(); c.translate(x, y); c.fillStyle = colour;
  for (let i = 0; i < petals; i++) { c.rotate(2 * Math.PI / petals); c.beginPath(); c.ellipse(0, -r * 0.6, r * 0.24, r * 0.42, 0, 0, 7); c.fill(); }
  c.fillStyle = middle; c.beginPath(); c.arc(0, 0, r * 0.24, 0, 7); c.fill(); c.restore();
}
function leaf(c: Ctx, x: number, y: number, len: number, angle: number, colour: string) {
  c.save(); c.translate(x, y); c.rotate(angle); c.fillStyle = colour; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(len * 0.5, -len * 0.32, len, 0); c.quadraticCurveTo(len * 0.5, len * 0.32, 0, 0); c.fill(); c.restore();
}
function corners(w: number, h: number, m: number, draw: (x: number, y: number, dx: number, dy: number) => void) { draw(m, m, 1, 1); draw(w - m, m, -1, 1); draw(m, h - m, 1, -1); draw(w - m, h - m, -1, -1); }
export type Invitation = { design: string; top: string; hosts: string; invite: string; names: string; occasion: string; when: string; where: string; note: string };
export const DESIGNS: Record<string, [paper: string, main: string, accent: string, ink: string]> = { marigold: ["#fff8e8", "#8a1f2d", "#e08a1e", "#3a2320"], leaf: ["#f6faf3", "#1f5c3f", "#c49a2c", "#22332a"], night: ["#1c2446", "#f0cf7a", "#d9a441", "#f6f1e2"], rose: ["#fff6f7", "#9c2f55", "#e39ab0", "#40262e"] };
export function invitation(c: Ctx, w: number, h: number, v: Invitation) {
  const u = w / 1000, [paper, main, accent, ink] = DESIGNS[v.design] ?? DESIGNS.marigold!, x = w / 2;
  c.fillStyle = paper; c.fillRect(0, 0, w, h);
  box(c, 36 * u, w, h, main, 5 * u); box(c, 50 * u, w, h, accent, 2 * u);
  if (v.design === "marigold") for (let i = 0; i < 11; i++) { const gx = (90 + i * 82) * u, drop = (66 + 34 * Math.sin(i / 10 * Math.PI)) * u; line(c, gx, 50 * u, gx, 50 * u + drop, "#4d7a3a", 3 * u); for (let k = 1; k <= 3; k++) flower(c, gx, 50 * u + drop * k / 3, 25 * u, 10, k % 2 ? accent : "#f2b632", main); }
  else if (v.design === "leaf") corners(w, h, 60 * u, (a, b, dx, dy) => { for (let i = 0; i < 7; i++) { leaf(c, a + dx * i * 26 * u, b + dy * 6 * u, 60 * u, Math.atan2(dy * 0.9, dx * 0.6), i % 2 ? main : accent); leaf(c, a + dx * 6 * u, b + dy * i * 26 * u, 60 * u, Math.atan2(dy * 0.6, dx * 0.9), i % 2 ? accent : main); } });
  else if (v.design === "night") { for (let i = 0; i < 70; i++) { c.globalAlpha = 0.25 + (i % 5) * 0.12; c.fillStyle = main; c.beginPath(); c.arc((70 + (i * 367) % 860) * u, 70 * u + (i * 211 % 1000) / 1000 * (h - 140 * u), (1.5 + i % 3) * u, 0, 7); c.fill(); } c.globalAlpha = 1; corners(w, h, 50 * u, (a, b) => flower(c, a, b, 56 * u, 12, accent, main)); }
  else corners(w, h, 92 * u, (a, b, dx, dy) => { leaf(c, a, b, 120 * u, Math.atan2(dy * 0.35, dx), "#7d9c6b"); leaf(c, a, b, 120 * u, Math.atan2(dy, dx * 0.35), "#7d9c6b"); flower(c, a, b, 62 * u, 9, accent, main); flower(c, a + dx * 78 * u, b, 36 * u, 7, main, accent); flower(c, a, b + dy * 78 * u, 36 * u, 7, main, accent); });
  // Measure first, then centre what is there between the top and bottom decoration.
  const parts: [string, TextStyle, number][] = [
    [v.top, { size: 30 * u, colour: main, lines: 2, font: SERIF }, 26], [v.hosts, { size: 32 * u, colour: ink, lines: 3, font: SERIF }, 14], [v.invite, { size: 28 * u, colour: ink, lines: 4 }, 34],
    [v.occasion, { size: 40 * u, colour: accent === "#e39ab0" ? main : v.design === "night" ? accent : main, lines: 2, font: SERIF, bold: true }, 26], [v.names, { size: 78 * u, min: 34 * u, colour: main, lines: 3, font: SERIF, bold: true, leading: 1.25 }, 40],
    [v.when, { size: 34 * u, colour: ink, lines: 3, bold: true }, 20], [v.where, { size: 32 * u, colour: ink, lines: 4 }, 28], [v.note, { size: 27 * u, colour: ink, lines: 4 }, 0]];
  const place = (from: number, k: number) => parts.reduce((y, [t, s, gap]) => t.trim() ? write(c, t, x, y, w * 0.72, { ...s, size: s.size * k, min: (s.min ?? s.size * 0.5) * k }) + gap * u * k : y, from);
  const top = 190 * u, room = h - 330 * u;
  let k = 1, tall = 0;
  c.save(); c.beginPath(); c.rect(0, 0, 0, 0); c.clip();
  for (; k > 0.4; k *= 0.94) { tall = place(0, k); if (tall <= room) break; }
  c.restore();
  place(top + Math.max(0, (room - tall) / 2), k);
  write(c, CARD_NOTICE, x, h - 88 * u, w * 0.5, { size: 17 * u, lines: 2, colour: ink });
}
