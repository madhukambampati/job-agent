/** CSS made from a few settings. The same text is shown to copy and applied to the preview. */
export type Set = Record<string, string | number | boolean>;
export type Control = { key: string; label: string; def: number; min: number; max: number; step?: number; unit?: string } | { key: string; label: string; def: string; choices?: [string, string][] } | { key: string; label: string; def: boolean };
export interface CssPage { controls: Control[]; css: (s: Set) => string; /** A lower limit that depends on the other settings. */ max?: (key: string, s: Set) => number | undefined; /** Shown inside the preview. */ sample?: string; html?: (s: Set) => string }

const range = (key: string, label: string, def: number, min: number, max: number, unit = "px", step = 1): Control => ({ key, label, def, min, max, unit, step });
const colour = (key: string, label: string, def: string): Control => ({ key, label, def });
export function rgb(hex: string): [number, number, number] { const m = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex); if (!m) throw new Error("Choose a colour."); return [1, 2, 3].map(i => parseInt(m[i]!, 16)) as [number, number, number]; }
const alpha = (hex: unknown, percent: unknown) => `rgb(${rgb(String(hex)).join(" ")} / ${percent}%)`;
const luminance = (hex: string) => { const [r, g, b] = rgb(hex).map(v => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) as [number, number, number]; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** Black or white, whichever is easier to read on the colour. */
export const readable = (hex: string) => (luminance(hex) > 0.179 ? "#000000" : "#ffffff");

export function toHsl(hex: string): [number, number, number] {
  const [r, g, b] = rgb(hex).map(v => v / 255) as [number, number, number], max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l];
}
export function fromHsl(h: number, s: number, l: number): string {
  const f = (n: number) => { const k = (n + (((h % 360) + 360) % 360) / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0"); };
  return `#${f(0)}${f(8)}${f(4)}`;
}
export function paletteOf(hex: string): { name: string; colours: string[] }[] {
  const [h, s, l] = toHsl(hex), turn = (...by: number[]) => [hex, ...by.map(x => fromHsl(h + x, s, l))];
  return [
    { name: "Shades", colours: [0.95, 0.88, 0.76, 0.64, 0.52, 0.42, 0.33, 0.24, 0.15].map(x => fromHsl(h, s, x)) },
    { name: "Neighbours", colours: turn(-30, 30) }, { name: "Opposite", colours: turn(180) },
    { name: "Split opposite", colours: turn(150, 210) }, { name: "Three even", colours: turn(120, 240) }, { name: "Four even", colours: turn(90, 180, 270) },
  ];
}

export const CSS_PAGES: Record<string, CssPage> = {
  "css-gradient-generator": {
    controls: [{ key: "type", label: "Type", def: "linear", choices: [["linear", "Linear"], ["radial", "Radial"], ["conic", "Conic"]] }, range("angle", "Angle", 135, 0, 360, "°"), colour("a", "First colour", "#4f46e5"), colour("b", "Middle colour", "#db2777"), { key: "mid", label: "Use the middle colour", def: true }, colour("c", "Last colour", "#f59e0b"), range("at", "Middle position", 50, 0, 100, "%")],
    css: s => { const stops = [s.a, ...(s.mid ? [`${s.b} ${s.type === "conic" ? `${Number(s.at) * 3.6}deg` : `${s.at}%`}`] : []), s.c].join(", "); return `background: ${s.type === "linear" ? `linear-gradient(${s.angle}deg` : s.type === "radial" ? "radial-gradient(circle" : `conic-gradient(from ${s.angle}deg`}, ${stops});`; },
  },
  "css-shadow-generator": {
    controls: [range("x", "Across", 0, -60, 60), range("y", "Down", 12, -60, 60), range("blur", "Blur", 28, 0, 120), range("spread", "Spread", -6, -40, 40), colour("c", "Colour", "#0f172a"), range("o", "Opacity", 35, 0, 100, "%"), { key: "inset", label: "Inside the box", def: false }],
    css: s => `box-shadow: ${s.inset ? "inset " : ""}${s.x}px ${s.y}px ${s.blur}px ${s.spread}px ${alpha(s.c, s.o)};`,
  },
  "css-text-shadow-generator": {
    controls: [range("x", "Across", 2, -30, 30), range("y", "Down", 3, -30, 30), range("blur", "Blur", 6, 0, 60), colour("c", "Shadow colour", "#db2777"), range("o", "Opacity", 60, 0, 100, "%"), colour("t", "Text colour", "#1e1b4b")],
    css: s => `color: ${s.t};\ntext-shadow: ${s.x}px ${s.y}px ${s.blur}px ${alpha(s.c, s.o)};`, sample: "Hello",
  },
  "css-border-radius-generator": {
    controls: [range("a", "Top left", 40, 0, 200), range("b", "Top right", 12, 0, 200), range("c", "Bottom right", 40, 0, 200), range("d", "Bottom left", 12, 0, 200), { key: "unit", label: "Unit", def: "px", choices: [["px", "px"], ["%", "%"]] }],
    css: s => { const all = [s.a, s.b, s.c, s.d].map(v => `${s.unit === "%" ? Math.min(100, Number(v)) : v}${s.unit}`); return `border-radius: ${new Set(all).size === 1 ? all[0] : all.join(" ")};`; },
    max: (key, s) => s.unit === "%" && "abcd".includes(key) ? 100 : undefined,
  },
  "css-glass-generator": {
    controls: [range("blur", "Blur", 12, 0, 40), range("o", "Opacity", 25, 0, 90, "%"), colour("c", "Colour", "#ffffff"), range("r", "Corner radius", 18, 0, 60), range("line", "Border strength", 45, 0, 100, "%")],
    css: s => `background: ${alpha(s.c, s.o)};\n-webkit-backdrop-filter: blur(${s.blur}px);\nbackdrop-filter: blur(${s.blur}px);\nborder: 1px solid ${alpha(s.c, s.line)};\nborder-radius: ${s.r}px;`, sample: "Glass",
  },
  "css-button-generator": {
    controls: [{ key: "text", label: "Text", def: "Get started" }, colour("c", "Colour", "#1d4ed8"), range("size", "Text size", 16, 12, 32), range("px", "Side padding", 22, 4, 60), range("py", "Top padding", 12, 4, 30), range("r", "Corner radius", 10, 0, 40), { key: "outline", label: "Outline only", def: false }],
    html: s => `<button class="button">${String(s.text).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!)}</button>`,
    css: s => { const [h, sat, l] = toHsl(String(s.c)), darker = fromHsl(h, sat, Math.max(0, l - 0.1)); return `.button {\n  padding: ${s.py}px ${s.px}px;\n  border: 2px solid ${s.c};\n  border-radius: ${s.r}px;\n  background: ${s.outline ? "transparent" : s.c};\n  color: ${s.outline ? s.c : readable(String(s.c))};\n  font: 600 ${s.size}px/1.2 system-ui, sans-serif;\n  cursor: pointer;\n}\n.button:hover {\n  background: ${darker};\n  border-color: ${darker};\n  color: ${readable(darker)};\n}\n.button:focus-visible {\n  outline: 3px solid ${s.c};\n  outline-offset: 3px;\n}`; },
  },
  "css-grid-generator": {
    controls: [range("cols", "Columns", 3, 1, 12, ""), range("rows", "Rows", 2, 1, 12, ""), range("cg", "Space between columns", 16, 0, 60), range("rg", "Space between rows", 16, 0, 60), { key: "auto", label: "Fit as many columns as the screen allows", def: false }, range("min", "Smallest column", 180, 60, 400)],
    css: s => `display: grid;\ngrid-template-columns: repeat(${s.auto ? `auto-fit, minmax(min(100%, ${s.min}px), 1fr)` : `${s.cols}, minmax(0, 1fr)`});\n${s.auto ? "" : `grid-template-rows: repeat(${s.rows}, auto);\n`}gap: ${s.rg}px ${s.cg}px;`,
  },
  "color-palette-generator": { controls: [colour("c", "Your colour", "#1d4ed8")], css: s => paletteOf(String(s.c)).map(p => `/* ${p.name} */\n${p.colours.map((c, i) => `--${p.name.toLowerCase().replace(/ /g, "-")}-${i + 1}: ${c};`).join("\n")}`).join("\n\n") },
};
export const defaultsOf = (p: CssPage): Set => Object.fromEntries(p.controls.map(c => [c.key, c.def]));
/** Plain "property: value;" lines as a style object. */
export const styleOf = (css: string) => Object.fromEntries(css.split(";").map(l => l.trim()).filter(Boolean).map(l => { const i = l.indexOf(":"); return [l.slice(0, i).trim(), l.slice(i + 1).trim()] as const; }));
