/** Outlines of the preset shapes slides use most, as SVG paths from the top left corner. */
export function presetPath(name: string, w: number, h: number, adj: Record<string, number>): string {
  const s = Math.min(w, h), a = (n: string, d: number) => (Number.isFinite(adj[n]) ? adj[n]! : d) / 100000;
  const poly = (...p: number[]) => { let d = ""; for (let i = 0; i < p.length; i += 2) d += `${i ? "L" : "M"}${p[i]} ${p[i + 1]}`; return `${d}Z`; };
  const round = (tl: number, tr: number, br: number, bl: number) => `M${tl} 0L${w - tr} 0${tr ? `A${tr} ${tr} 0 0 1 ${w} ${tr}` : ""}L${w} ${h - br}${br ? `A${br} ${br} 0 0 1 ${w - br} ${h}` : ""}L${bl} ${h}${bl ? `A${bl} ${bl} 0 0 1 0 ${h - bl}` : ""}L0 ${tl}${tl ? `A${tl} ${tl} 0 0 1 ${tl} 0` : ""}Z`;
  const ring = (rx: number, ry: number, back = false) => `M${w / 2 - rx} ${h / 2}A${rx} ${ry} 0 1 ${back ? 0 : 1} ${w / 2 + rx} ${h / 2}A${rx} ${ry} 0 1 ${back ? 0 : 1} ${w / 2 - rx} ${h / 2}Z`;
  const regular = (n: number, inner = 1, turn = -90) => { const p: number[] = [], k = inner === 1 ? n : n * 2; for (let i = 0; i < k; i++) { const t = (turn + 360 / k * i) * Math.PI / 180, r = i % 2 && inner !== 1 ? inner : 1; p.push(w / 2 * (1 + r * Math.cos(t)), h / 2 * (1 + r * Math.sin(t))); } return poly(...p); };
  const arrow = (len: number, wide: number, head: number, thick: number) => { const y1 = wide * (1 - thick) / 2, y2 = wide - y1, x = Math.max(0, len - head); return [0, y1, x, y1, x, 0, len, wide / 2, x, wide, x, y2, 0, y2]; };
  const map = (p: number[], f: (x: number, y: number) => [number, number]) => { const q: number[] = []; for (let i = 0; i < p.length; i += 2) q.push(...f(p[i]!, p[i + 1]!)); return poly(...q); };
  const head = a("adj2", 50000) * s, thick = a("adj1", 50000), corner = Math.min(0.5, a("adj", 16667)) * s;
  switch (name) {
    case "line": case "straightConnector1": return `M0 0L${w} ${h}`;
    case "bentConnector2": return `M0 0L${w} 0L${w} ${h}`;
    case "bentConnector3": { const x = w * a("adj1", 50000); return `M0 0L${x} 0L${x} ${h}L${w} ${h}`; }
    case "curvedConnector3": return `M0 0C${w / 2} 0 ${w / 2} ${h} ${w} ${h}`;
    case "ellipse": case "flowChartConnector": return ring(w / 2, h / 2);
    case "donut": { const t = Math.min(0.5, a("adj", 25000)) * s; return ring(w / 2, h / 2) + ring(w / 2 - t, h / 2 - t, true); }
    case "roundRect": case "flowChartAlternateProcess": case "wedgeRoundRectCallout": return round(corner, corner, corner, corner);
    case "flowChartTerminator": return round(s / 2, s / 2, s / 2, s / 2);
    case "round1Rect": return round(0, corner, 0, 0);
    case "round2SameRect": { const r = Math.min(0.5, a("adj1", 16667)) * s, b = Math.min(0.5, a("adj2", 0)) * s; return round(r, r, b, b); }
    case "round2DiagRect": { const r = Math.min(0.5, a("adj1", 16667)) * s, b = Math.min(0.5, a("adj2", 0)) * s; return round(r, b, r, b); }
    case "snip1Rect": return poly(0, 0, w - corner, 0, w, corner, w, h, 0, h);
    case "triangle": case "flowChartExtract": return poly(w * a("adj", 50000), 0, w, h, 0, h);
    case "rtTriangle": return poly(0, 0, w, h, 0, h);
    case "diamond": case "flowChartDecision": return poly(w / 2, 0, w, h / 2, w / 2, h, 0, h / 2);
    case "parallelogram": case "flowChartInputOutput": { const d = Math.min(w, a("adj", 25000) * s); return poly(d, 0, w, 0, w - d, h, 0, h); }
    case "trapezoid": { const d = Math.min(w / 2, a("adj", 25000) * s); return poly(d, 0, w - d, 0, w, h, 0, h); }
    case "pentagon": return regular(5);
    case "hexagon": { const d = Math.min(w / 2, a("adj", 25000) * s); return poly(d, 0, w - d, 0, w, h / 2, w - d, h, d, h, 0, h / 2); }
    case "octagon": { const d = Math.min(0.5, a("adj", 29289)) * s; return poly(d, 0, w - d, 0, w, d, w, h - d, w - d, h, d, h, 0, h - d, 0, d); }
    case "homePlate": { const d = Math.min(w, a("adj", 50000) * s); return poly(0, 0, w - d, 0, w, h / 2, w - d, h, 0, h); }
    case "chevron": { const d = Math.min(w, a("adj", 50000) * s); return poly(0, 0, w - d, 0, w, h / 2, w - d, h, 0, h, d, h / 2); }
    case "rightArrow": return poly(...arrow(w, h, head, thick));
    case "leftArrow": return map(arrow(w, h, head, thick), (x, y) => [w - x, y]);
    case "downArrow": return map(arrow(h, w, head, thick), (x, y) => [y, x]);
    case "upArrow": return map(arrow(h, w, head, thick), (x, y) => [y, h - x]);
    case "leftRightArrow": { const y = h * (1 - thick) / 2, d = Math.min(w / 2, head); return poly(0, h / 2, d, 0, d, y, w - d, y, w - d, 0, w, h / 2, w - d, h, w - d, h - y, d, h - y, d, h); }
    case "star4": return regular(4, 0.38); case "star5": return regular(5, 0.382); case "star6": return regular(6, 0.577); case "star8": return regular(8, 0.75);
    case "plus": case "mathPlus": { const d = Math.min(0.5, a("adj", 25000)) * s; return poly(d, 0, w - d, 0, w - d, d, w, d, w, h - d, w - d, h - d, w - d, h, d, h, d, h - d, 0, h - d, 0, d, d, d); }
    case "leftBracket": return `M${w} 0L0 0L0 ${h}L${w} ${h}`; case "rightBracket": return `M0 0L${w} 0L${w} ${h}L0 ${h}`;
    default: return poly(0, 0, w, 0, w, h, 0, h);
  }
}

/** How far text keeps from a shape's edges: top, right, bottom, left. */
export function textInset(name: string, w: number, h: number): [number, number, number, number] {
  const s = Math.min(w, h), all = (x: number, y = x): [number, number, number, number] => [h * y, w * x, h * y, w * x];
  if (/^(ellipse|donut|flowChartConnector)$/.test(name)) return all(0.146);
  if (/^(diamond|flowChartDecision)$/.test(name)) return all(0.25);
  if (/^(triangle|flowChartExtract)$/.test(name)) return [h / 2, w / 4, 0, w / 4];
  if (name === "rtTriangle") return [h * 0.58, w * 0.42, h * 0.08, w * 0.08];
  if (name === "star5") return [h * 0.38, w * 0.31, h * 0.23, w * 0.31];
  if (name === "chevron") return [0, s / 2, 0, s / 2];
  if (/^(hexagon|octagon)$/.test(name)) return all(0.1);
  return [0, 0, 0, 0];
}

/** Splits a path of absolute M, L, C, Q, A and Z commands into moves, lines and cubic curves. */
export function pathSteps(d: string): { op: "M" | "L" | "C" | "Z"; p: number[] }[] {
  const out: { op: "M" | "L" | "C" | "Z"; p: number[] }[] = []; let x = 0, y = 0;
  for (const [, op, args] of d.matchAll(/([MLCQAZ])([^MLCQAZ]*)/g)) {
    const p = (args!.match(/-?[\d.]+(?:e-?\d+)?/gi) ?? []).map(Number);
    if (op === "Z") { out.push({ op, p: [] }); continue; }
    if (op === "M" || op === "L" || op === "C") out.push({ op, p });
    else if (op === "Q") out.push({ op: "C", p: [x + (p[0]! - x) * 2 / 3, y + (p[1]! - y) * 2 / 3, p[2]! + (p[0]! - p[2]!) * 2 / 3, p[3]! + (p[1]! - p[3]!) * 2 / 3, p[2]!, p[3]!] });
    else {
      // Arc between two points on an upright ellipse, in quarter turns or less.
      const [rx0, ry0, , large, sweep, ex, ey] = p as [number, number, number, number, number, number, number], mx = (x - ex) / 2, my = (y - ey) / 2;
      const grow = Math.max(1, Math.sqrt((mx / rx0) ** 2 + (my / ry0) ** 2)), rx = rx0 * grow, ry = ry0 * grow, q = (mx / rx) ** 2 + (my / ry) ** 2;
      const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, 1 / (q || 1) - 1)), cx = k * rx * my / ry + (x + ex) / 2, cy = -k * ry * mx / rx + (y + ey) / 2;
      const from = Math.atan2((y - cy) / ry, (x - cx) / rx); let turn = Math.atan2((ey - cy) / ry, (ex - cx) / rx) - from;
      if (sweep && turn <= 0) turn += 2 * Math.PI; else if (!sweep && turn >= 0) turn -= 2 * Math.PI;
      const n = Math.ceil(Math.abs(turn) / (Math.PI / 2) - 1e-9), step = turn / n, t = 4 / 3 * Math.tan(step / 4);
      for (let i = 0; i < n; i++) {
        const a = from + step * i, b = a + step;
        out.push({ op: "C", p: [cx + rx * (Math.cos(a) - t * Math.sin(a)), cy + ry * (Math.sin(a) + t * Math.cos(a)), cx + rx * (Math.cos(b) + t * Math.sin(b)), cy + ry * (Math.sin(b) - t * Math.cos(b)), cx + rx * Math.cos(b), cy + ry * Math.sin(b)] });
      }
    }
    [x, y] = p.slice(-2) as [number, number];
  }
  return out;
}
