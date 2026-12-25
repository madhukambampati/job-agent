/** The small part of CSS that matters for a printed page: which declarations apply to which element. */
export type Decls = Record<string, string>;
interface Hit { weight: number; order: number; decls: Decls }

export function parseDecls(text: string): { normal: Decls; important: Decls } {
  const normal: Decls = {}, important: Decls = {};
  // Split on semicolons outside quotes and brackets, as in url(data:image/png;base64,…).
  for (const part of text.match(/(?:[^;"'(]|"[^"]*"|'[^']*'|\([^)]*\)|["'(])+/g) ?? []) {
    const i = part.indexOf(":");
    if (i < 1) continue;
    const name = part.slice(0, i).trim().toLowerCase();
    let value = part.slice(i + 1).trim(), into = normal;
    if (/!\s*important$/i.test(value)) { value = value.replace(/\s*!\s*important$/i, ""); into = important; }
    if (/^[a-z-]+$/.test(name) && value) expand(name, value, into);
  }
  return { normal, important };
}

/** Writes shorthands out in full, so that a later longhand or shorthand wins as it should. */
function expand(name: string, value: string, into: Decls) {
  if (name === "margin" || name === "padding") {
    const v = value.split(/\s+/);
    ["top", "right", "bottom", "left"].forEach((side, i) => { into[`${name}-${side}`] = v[i] ?? v[i - 2] ?? v[0]!; });
  } else if (name === "border") for (const s of ["top", "right", "bottom", "left"]) into[`border-${s}`] = value;
  else if (name === "background") { const c = /#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|^[a-z]+$/i.exec(value)?.[0]; if (c) into["background-color"] = c; }
  else if (name === "font") {
    const m = /^(.*?)([\d.]+(?:px|pt|em|rem|%|in|cm|mm)|(?:x{1,2}-)?(?:small|large)|medium)(?:\/(\S+))?\s+(.+)$/i.exec(value);
    if (!m) return;
    if (/bold|[6-9]00/.test(m[1]!)) into["font-weight"] = "bold";
    if (/italic|oblique/.test(m[1]!)) into["font-style"] = "italic";
    into["font-size"] = m[2]!; into["font-family"] = m[4]!;
    if (m[3]) into["line-height"] = m[3];
  } else if (name === "text-decoration-line") into["text-decoration"] = value;
  else if (name === "break-before" || name === "break-after") into[`page-${name}`] = value;
  else if (name === "list-style") {
    const t = /none|disc|circle|square|decimal|(?:lower|upper)-(?:roman|alpha|latin)/i.exec(value)?.[0];
    if (t) into["list-style-type"] = t;
  } else into[name] = value;
}

/** Rules of a style sheet, with blocks for print and all media opened and other at-rules left out. */
export function parseSheet(text: string, rules: { selector: string; body: string }[] = [], depth = 0): { selector: string; body: string }[] {
  const css = depth ? text : text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/<!--|-->/g, "");
  let i = 0;
  while (i < css.length) {
    let j = i;
    while (j < css.length && css[j] !== "{" && css[j] !== ";") j++;
    const head = css.slice(i, j).trim();
    if (j >= css.length) break;
    if (css[j] === ";") { i = j + 1; continue; }
    let level = 1, k = j + 1;
    for (let quote = ""; k < css.length && level; k++) {
      const c = css[k]!;
      if (quote) { if (c === "\\") k++; else if (c === quote) quote = ""; }
      else if (c === '"' || c === "'") quote = c;
      else if (c === "{") level++;
      else if (c === "}") level--;
    }
    const body = css.slice(j + 1, level ? k : k - 1);
    if (head[0] === "@") {
      // Conditions on size are for screens; the page has its own.
      if (depth < 4 && (/^@supports/i.test(head) || (/^@media/i.test(head) && /\b(all|print)\b/i.test(head) && !/not|width|height|amzn/i.test(head)))) parseSheet(body, rules, depth + 1);
    } else if (head) rules.push({ selector: head.replace(/^[^;]*;/, "").trim(), body });
    i = k;
  }
  return rules;
}

const specificity = (s: string) => (s.match(/#[\w-]+/g)?.length ?? 0) * 10_000 + (s.match(/\.[\w-]+|\[[^\]]*\]|:(?!:)[\w-]+/g)?.length ?? 0) * 100 + (s.replace(/[#.:][\w-]+|\[[^\]]*\]/g, " ").match(/[a-z][\w-]*/gi)?.length ?? 0);

/** Finds each element's declarations: style sheets in order, then its style attribute. */
export function styleMap(root: ParentNode, sheets: string[]): (e: Element) => Decls {
  const hits = new Map<Element, Hit[]>();
  let order = 0;
  for (const sheet of sheets) for (const { selector, body } of parseSheet(sheet)) {
    const { normal, important } = parseDecls(body);
    for (const one of selector.split(/,(?![^([]*[)\]])/)) {
      const s = one.trim();
      if (!s || /::|:(before|after|hover|focus|active|visited|first-letter|first-line)\b/i.test(s)) continue;
      let found: Element[];
      try { found = [...root.querySelectorAll(s)]; } catch { continue; }
      const weight = specificity(s);
      for (const e of found) {
        const list = hits.get(e) ?? [];
        list.push({ weight, order: order++, decls: normal });
        if (Object.keys(important).length) list.push({ weight: weight + 1e9, order: order++, decls: important });
        hits.set(e, list);
      }
    }
  }
  return e => {
    const inline = e.getAttribute("style"), own = inline ? parseDecls(inline) : undefined;
    const list = (hits.get(e) ?? []).sort((a, b) => a.weight - b.weight || a.order - b.order);
    const plain = list.filter(h => h.weight < 1e9), strong = list.filter(h => h.weight >= 1e9);
    return Object.assign({}, ...plain.map(h => h.decls), own?.normal, ...strong.map(h => h.decls), own?.important) as Decls;
  };
}

const NAMED: Record<string, string> = { black: "000000", white: "FFFFFF", red: "FF0000", green: "008000", blue: "0000FF", yellow: "FFFF00", gray: "808080", grey: "808080", silver: "C0C0C0", maroon: "800000", purple: "800080", fuchsia: "FF00FF", magenta: "FF00FF", lime: "00FF00", olive: "808000", navy: "000080", teal: "008080", aqua: "00FFFF", cyan: "00FFFF", orange: "FFA500", brown: "A52A2A", darkred: "8B0000", darkblue: "00008B", darkgreen: "006400", darkgray: "A9A9A9", darkgrey: "A9A9A9", dimgray: "696969", dimgrey: "696969", lightgray: "D3D3D3", lightgrey: "D3D3D3", whitesmoke: "F5F5F5", gainsboro: "DCDCDC", crimson: "DC143C", gold: "FFD700", indigo: "4B0082", pink: "FFC0CB", beige: "F5F5DC", ivory: "FFFFF0", lightyellow: "FFFFE0", lightblue: "ADD8E6", steelblue: "4682B4", royalblue: "4169E1", tomato: "FF6347" };
/** RRGGBB; undefined for transparent, inherited or unknown colours. */
export function cssColor(v: string | undefined): string | undefined {
  if (!v) return undefined;
  const s = v.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3,8})$/.exec(s)?.[1];
  if (hex) {
    if (hex.length === 8 ? hex.endsWith("00") : hex.length === 4 && hex.endsWith("0")) return undefined;
    return (hex.length < 6 ? [...hex.slice(0, 3)].map(c => c + c).join("") : hex.slice(0, 6)).toUpperCase();
  }
  const rgb = /^rgba?\(\s*([\d.]+)(%?)[\s,]+([\d.]+)%?[\s,]+([\d.]+)%?(?:[\s,/]+([\d.]+))?/.exec(s);
  if (rgb) {
    if (rgb[5] !== undefined && Number(rgb[5]) < 0.1) return undefined;
    return [rgb[1], rgb[3], rgb[4]].map(n => Math.min(255, Math.round(Number(n) * (rgb[2] ? 2.55 : 1))).toString(16).padStart(2, "0")).join("").toUpperCase();
  }
  return NAMED[s];
}

/** A length in points. `em` and percentages use the sizes given; `zoom` scales absolute units. */
export function cssLength(v: string | undefined, em: number, whole: number, root: number, zoom = 1): number | undefined {
  const m = /^(-?(?:\d+\.?\d*|\.\d+))(px|pt|pc|em|rem|ex|ch|%|in|cm|mm)?$/i.exec(v?.trim() ?? "");
  if (!m) return undefined;
  const n = Number(m[1]);
  switch (m[2]?.toLowerCase()) {
    case "em": return n * em;
    case "rem": return n * root;
    case "ex": case "ch": return n * em * 0.5;
    case "%": return n * whole / 100;
    case "pt": return n * zoom;
    case "pc": return n * 12 * zoom;
    case "in": return n * 72 * zoom;
    case "cm": return n * 72 / 2.54 * zoom;
    case "mm": return n * 72 / 25.4 * zoom;
    case "px": return n * 0.75 * zoom;
    default: return n === 0 ? 0 : undefined;
  }
}
