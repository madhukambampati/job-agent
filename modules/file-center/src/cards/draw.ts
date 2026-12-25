/** Our own certificate, card and invitation designs, drawn on a canvas so that every script is shaped by the browser. */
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
function picture(c: Ctx, img: CanvasImageSource & { width: number; height: number }, x: number, y: number, w: number, h: number, cover = false) {
  const k = (cover ? Math.max : Math.min)(w / img.width, h / img.height), dw = img.width * k, dh = img.height * k;
  c.save(); if (cover) { c.beginPath(); c.rect(x, y, w, h); c.clip(); }
  c.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); c.restore();
}

export type Certificate = { design: string; colour: string; title: string; intro: string; name: string; body: string; date: string; sign1: string; sign2: string; org: string; logo?: ImageBitmap };
export function certificate(c: Ctx, w: number, h: number, v: Certificate) {
  const u = h / 1000, col = v.colour, x = w / 2;
  c.fillStyle = v.design === "classic" ? "#fffdf6" : "#ffffff"; c.fillRect(0, 0, w, h);
  if (v.design === "classic") {
    box(c, 34 * u, w, h, col, 14 * u); box(c, 56 * u, w, h, "#b8902f", 3 * u);
    corners(w, h, 56 * u, (a, b) => flower(c, a, b, 44 * u, 8, "#b8902f", col));
  } else if (v.design === "modern") {
    c.fillStyle = col; for (const [a, b, d, e] of [[0, 0, 1, 1], [w, h, -1, -1]] as const) { c.globalAlpha = 1; c.beginPath(); c.moveTo(a, b); c.lineTo(a + d * 300 * u, b); c.lineTo(a, b + e * 300 * u); c.fill(); c.globalAlpha = 0.25; c.beginPath(); c.moveTo(a, b); c.lineTo(a + d * 420 * u, b); c.lineTo(a, b + e * 420 * u); c.fill(); } c.globalAlpha = 1;
  } else { box(c, 40 * u, w, h, col, 3 * u); corners(w, h, 40 * u, (a, b, dx, dy) => { line(c, a, b + dy * 90 * u, a, b, col, 14 * u); line(c, a - dx * 7 * u, b, a + dx * 90 * u, b, col, 14 * u); }); }
  let y = (v.logo ? 92 : 140) * u;
  if (v.logo) { picture(c, v.logo, x - 110 * u, y, 220 * u, 100 * u); y += 108 * u; }
  y = write(c, v.org, x, y, w * 0.72, { size: 34 * u, bold: true, colour: "#444444" }) + 22 * u;
  y = write(c, v.title, x, y, w * 0.78, { size: 76 * u, font: SERIF, bold: true, colour: col }) + 34 * u;
  y = write(c, v.intro, x, y, w * 0.7, { size: 28 * u, colour: "#555555", lines: 2 }) + 22 * u;
  y = write(c, v.name, x, y, w * 0.74, { size: 74 * u, font: SERIF, italic: !/[^\u0000-\u024F]/.test(v.name), colour: "#1d1d1d" });
  line(c, x - w * 0.25, y + 4 * u, x + w * 0.25, y + 4 * u, col, 2 * u);
  write(c, v.body, x, y + 34 * u, w * 0.72, { size: 31 * u, min: 17 * u, lines: Math.max(1, Math.floor((790 * u - y) / (42 * u))), colour: "#333333" });
  const at = 868 * u;
  const signs = [v.date, v.sign1, v.sign2].filter(s => s.trim());
  signs.forEach((s, i) => { const sx = w * (i + 1) / (signs.length + 1); if (s !== v.date) line(c, sx - 140 * u, at, sx + 140 * u, at, "#777777", 2 * u); write(c, s, sx, at + 6 * u, w * 0.23, { size: 25 * u, lines: 2, min: 14 * u, colour: "#333333", leading: 1.2 }); });
}

export type IdCard = { colour: string; org: string; title: string; name: string; lines: [string, string][]; footer: string; logo?: ImageBitmap; photo?: ImageBitmap };
/** 85.6 × 54 mm, the size of a bank card. */
export function idCard(c: Ctx, w: number, h: number, v: IdCard) {
  const u = h / 540;
  c.fillStyle = "#ffffff"; c.fillRect(0, 0, w, h); c.fillStyle = v.colour; c.fillRect(0, 0, w, 112 * u); c.fillRect(0, h - 46 * u, w, 46 * u);
  if (v.logo) { c.fillStyle = "#ffffff"; c.fillRect(20 * u, 16 * u, 80 * u, 80 * u); picture(c, v.logo, 24 * u, 20 * u, 72 * u, 72 * u); }
  const left = v.logo ? 118 * u : 24 * u;
  write(c, v.org, left, 14 * u, w - left - 20 * u, { size: 38 * u, bold: true, colour: "#ffffff", align: "left" });
  write(c, v.title, left, 64 * u, w - left - 20 * u, { size: 24 * u, colour: "#ffffff", align: "left" });
  const px = 28 * u, py = 140 * u, pw = 216 * u, ph = 270 * u;
  if (v.photo) picture(c, v.photo, px, py, pw, ph, true); else { c.fillStyle = "#f1f1f1"; c.fillRect(px, py, pw, ph); write(c, "Photo", px + pw / 2, py + ph / 2 - 20 * u, pw, { size: 24 * u, colour: "#777777" }); }
  c.strokeStyle = v.colour; c.lineWidth = 3 * u; c.strokeRect(px, py, pw, ph);
  const tx = 272 * u, tw = w - tx - 24 * u;
  let y = write(c, v.name, tx, 128 * u, tw, { size: 42 * u, bold: true, colour: v.colour, align: "left", lines: 1 }) + 8 * u;
  const room = h - 60 * u - y, step = Math.min(50 * u, room / Math.max(1, v.lines.length));
  const label = Math.min(tw * 0.42, 190 * u);
  for (const [k, t] of v.lines) { write(c, k, tx, y, label - 10 * u, { size: step * 0.5, colour: "#666666", align: "left" }); write(c, t, tx + label, y, tw - label, { size: step * 0.54, bold: true, align: "left" }); y += step; }
  write(c, v.footer, w / 2, h - 42 * u, w - 40 * u, { size: 24 * u, colour: "#ffffff" });
}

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
}
