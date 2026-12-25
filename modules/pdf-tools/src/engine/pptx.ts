/**
 * Reads a PowerPoint .pptx into the document model: one page per slide, with shapes in place.
 * Text, colours and positions follow the slide, its layout, its master and the theme, in that order.
 * Pure apart from the DOMParser passed in. Lengths are in points.
 */
import { BASE_PARA, BASE_RUN, DocxError, formatNumber, type Block, type DocxModel, type Edges, type Inline, type Line, type Para, type ParaProps, type Parts, type RunProps, type Section, type Shape, type Table } from "./docx";
import { presetPath, textInset } from "./shapes";

const kids = (e: Element | undefined, name?: string) => e ? [...e.children].filter(c => !name || c.localName === name) : [];
const kid = (e: Element | undefined, ...path: string[]): Element | undefined => { let at = e; for (const n of path) { let next: Element | undefined; for (const c of at?.children ?? []) if (c.localName === n) { next = c; break; } at = next; } return at; };
const attr = (e: Element | undefined, name: string) => { for (const a of e?.attributes ?? []) if (a.localName === name) return a.value; return undefined; };
const pt = (s: string | undefined) => { const n = Number(s ?? 0) / 12700; return Number.isFinite(n) ? n : 0; };
const num = (s: string | undefined) => { if (s === undefined) return undefined; const n = Number(s.replace("%", "")); return Number.isFinite(n) ? s.endsWith("%") ? n * 1000 : n : undefined; };
const yes = (s: string | undefined) => s === undefined ? undefined : s === "1" || s === "true";

const PRESET: Record<string, string> = { black: "000000", white: "FFFFFF", red: "FF0000", green: "008000", blue: "0000FF", yellow: "FFFF00", orange: "FFA500", gray: "808080", grey: "808080", purple: "800080" };
/** Tints and shades are mixed in linear light. */
const linear = (v: number) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4, screen = (v: number) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
const byte = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, "0").toUpperCase();
export interface Colour { hex: string; alpha: number }
type Theme = { colours: Record<string, string>; major: string; minor: string; fills: Element[] };

function modify(hex: string, e: Element): Colour {
  let [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number], alpha = 1;
  const hsl = (change: (h: number, s: number, l: number) => [number, number, number]) => {
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l0 = (max + min) / 2;
    const h0 = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    const [h, s, l] = change(h0, d ? d / (1 - Math.abs(2 * l0 - 1)) : 0, l0).map((v, i) => i ? Math.min(1, Math.max(0, v)) : v) as [number, number, number];
    const f = (n: number) => { const k = (n + h * 2) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
    [r, g, b] = [f(0), f(8), f(4)];
  };
  for (const c of e.children) {
    const v = (num(attr(c, "val")) ?? 100000) / 100000;
    if (c.localName === "alpha") alpha = v;
    else if (c.localName === "lumMod") hsl((h, s, l) => [h, s, l * v]);
    else if (c.localName === "lumOff") hsl((h, s, l) => [h, s, l + v]);
    else if (c.localName === "satMod") hsl((h, s, l) => [h, s * v, l]);
    else if (c.localName === "shade") [r, g, b] = [r, g, b].map(x => screen(linear(x) * v)) as [number, number, number];
    else if (c.localName === "tint") [r, g, b] = [r, g, b].map(x => screen(1 - (1 - linear(x)) * v)) as [number, number, number];
  }
  return { hex: byte(r * 255) + byte(g * 255) + byte(b * 255), alpha };
}

interface Level { p: Partial<ParaProps>; r: Partial<RunProps>; bullet?: { none?: true; char?: string; auto?: string; start?: number; color?: string; size?: number } }
interface Rels { [id: string]: { type: string; target: string; external: boolean } }
interface Place { x: number; y: number; w: number; h: number; rot: number; flipH: boolean; flipV: boolean }
/** Maps a group's inner coordinates to the slide. */
interface Frame { sx: number; sy: number; dx: number; dy: number }
interface Part { path: string; root: Element; rels: Rels }

const AUTO: [RegExp, string][] = [[/^arabic/, "decimal"], [/^alphaLc/, "lowerLetter"], [/^alphaUc/, "upperLetter"], [/^romanLc/, "lowerRoman"], [/^romanUc/, "upperRoman"]];
/** Private-use codes of the Wingdings and Symbol bullets that slides use most. */
const SYMBOL: Record<string, string> = { "§": "•", "Ø": "›", "ü": "✓", "q": "□", "v": "•", "l": "•", "n": "•", "u": "•", "·": "•", "à": "→" };

export function readPptx(parts: Parts, parse: (xml: string) => Document): DocxModel {
  const text = new TextDecoder(), cache = new Map<string, Part | undefined>(), warnings = new Set<string>();
  const load = (path: string): Element | undefined => {
    const b = parts[path]; if (!b) return undefined;
    const d = parse(text.decode(b)).documentElement;
    return d.localName === "parsererror" || d.getElementsByTagName("parsererror").length ? undefined : d;
  };
  const resolve = (from: string, target: string) => {
    if (target.startsWith("/")) return target.slice(1);
    const at = from.split("/").slice(0, -1);
    for (const s of target.split("/")) if (s === "..") at.pop(); else if (s !== ".") at.push(s);
    return at.join("/");
  };
  const part = (path: string | undefined): Part | undefined => {
    if (!path) return undefined;
    if (cache.has(path)) return cache.get(path);
    const root = load(path), rels: Rels = {};
    for (const r of kids(load(path.replace(/([^/]+)$/, "_rels/$1.rels")))) {
      const external = attr(r, "TargetMode") === "External", target = attr(r, "Target") ?? "";
      rels[attr(r, "Id") ?? ""] = { type: (attr(r, "Type") ?? "").split("/").at(-1)!, target: external ? target : resolve(path, target), external };
    }
    const made = root && { path, root, rels };
    cache.set(path, made);
    return made;
  };
  const related = (p: Part | undefined, type: string) => part(Object.values(p?.rels ?? {}).find(r => r.type === type)?.target);

  const main = part(Object.values(part("_rels/.rels")?.rels ?? {}).find(r => r.type === "officeDocument")?.target ?? "ppt/presentation.xml") ?? part("ppt/presentation.xml");
  if (!main) throw new DocxError("This PowerPoint file is damaged and can't be read.");
  const size = kid(main.root, "sldSz"), W = pt(attr(size, "cx")) || 720, H = pt(attr(size, "cy")) || 540;

  const themes = new Map<string, Theme>();
  function themeOf(master: Part | undefined): Theme {
    const p = related(master, "theme"), known = themes.get(p?.path ?? "");
    if (known) return known;
    const e = kid(p?.root, "themeElements"), colours: Record<string, string> = {};
    for (const c of kids(kid(e, "clrScheme"))) { const v = c.children[0]; colours[c.localName] = (attr(v, "lastClr") ?? attr(v, "val") ?? "000000").toUpperCase(); }
    const face = (n: string) => attr(kid(e, "fontScheme", n, "latin"), "typeface") || "Arial";
    const t = { colours, major: face("majorFont"), minor: face("minorFont"), fills: [...kids(kid(e, "fmtScheme", "fillStyleLst")), ...kids(kid(e, "fmtScheme", "bgFillStyleLst"))] };
    themes.set(p?.path ?? "", t);
    return t;
  }

  /** Reads one slide with everything it inherits from. */
  function slide(self: Part): Section | null {
    if (attr(self.root, "show") === "0") return null;
    const layout = related(self, "slideLayout"), master = related(layout, "slideMaster"), theme = themeOf(master), map: Record<string, string> = {};
    for (const p of [master, layout, self]) {
      const m = kid(p?.root, "clrMap") ?? kid(p?.root, "clrMapOvr", "overrideClrMapping");
      for (const a of m?.attributes ?? []) map[a.localName] = a.value;
    }
    const colour = (e: Element | undefined, own?: Colour): Colour | undefined => {
      for (const c of e?.children ?? []) {
        const v = attr(c, "val") ?? "";
        let hex: string | undefined;
        if (c.localName === "srgbClr") hex = v;
        else if (c.localName === "sysClr") hex = attr(c, "lastClr") ?? (v === "window" ? "FFFFFF" : "000000");
        else if (c.localName === "prstClr") hex = PRESET[v] ?? "808080";
        else if (c.localName === "scrgbClr") hex = ["r", "g", "b"].map(k => byte(255 * ((num(attr(c, k)) ?? 0) / 100000) ** (1 / 2.2))).join("");
        else if (c.localName === "schemeClr") hex = v === "phClr" ? own?.hex : theme.colours[map[v] ?? v];
        if (hex && /^[\da-f]{6}$/i.test(hex)) return modify(hex, c);
      }
      return undefined;
    };
    /** undefined: nothing said here, so look further up. null: no fill. */
    const fill = (e: Element | undefined, from: Part, own?: Colour, group?: Shape["fill"] | null): Shape["fill"] | null | undefined => {
      for (const c of e?.localName.endsWith("Fill") ? [e] : e?.children ?? []) {
        if (c.localName === "noFill") return null;
        if (c.localName === "grpFill") return group ?? null;
        if (c.localName === "solidFill") { const v = colour(c, own); return v && { stops: [{ at: 0, ...v }] }; }
        if (c.localName === "pattFill") { const v = colour(kid(c, "bgClr"), own) ?? colour(kid(c, "fgClr"), own); return v && { stops: [{ at: 0, ...v }] }; }
        if (c.localName === "gradFill") {
          const stops = kids(kid(c, "gsLst")).flatMap(g => { const v = colour(g, own); return v ? [{ at: (num(attr(g, "pos")) ?? 0) / 100000, ...v }] : []; }).sort((a, b) => a.at - b.at);
          return stops.length ? { stops, angle: (num(attr(kid(c, "lin"), "ang")) ?? 5400000) / 60000 } : undefined;
        }
        if (c.localName === "blipFill") { const p = picture(c, from); return p ? { stops: [], picture: p } : null; }
      }
      return undefined;
    };
    const picture = (e: Element | undefined, from: Part) => {
      const blip = kid(e, "blip"), svg = [...blip?.getElementsByTagNameNS("*", "svgBlip") ?? []][0];
      const path = [blip, svg].map(b => from.rels[attr(b, "embed") ?? ""]).find(r => r && !r.external && parts[r.target])?.target;
      if (!path) return undefined;
      const s = kid(e, "srcRect"), crop = ["l", "t", "r", "b"].map(k => (num(attr(s, k)) ?? 0) / 100000) as [number, number, number, number];
      return { path, w: 0, h: 0, alt: "", ...(crop.some(v => v > 0) && crop.every(v => v >= 0 && v < 1) ? { crop } : {}) };
    };
    const line = (e: Element | undefined, from: Part, style: Element | undefined): Line | undefined => {
      const ln = kid(e, "ln"), ref = kid(style, "lnRef"), own = colour(ref), f = fill(ln, from, own);
      const used = f === undefined ? ln && !ref ? undefined : Number(attr(ref, "idx") ?? 0) > 0 && own ? { stops: [{ at: 0, ...own }] } : undefined : f;
      return used?.stops[0] ? { width: attr(ln, "w") ? pt(attr(ln, "w")) : 0.75, color: used.stops[0].hex } : undefined;
    };

    // -- Text
    const font = (s: string) => s.startsWith("+mj") ? theme.major : s.startsWith("+mn") ? theme.minor : s;
    function run(e: Element | undefined): Partial<RunProps> {
      if (!e) return {};
      const o: Partial<RunProps> = {}, sz = num(attr(e, "sz")), b = yes(attr(e, "b")), i = yes(attr(e, "i")), u = attr(e, "u"), strike = attr(e, "strike"), cap = attr(e, "cap"), base = num(attr(e, "baseline"));
      if (sz) o.size = sz / 100;
      if (b !== undefined) o.bold = b;
      if (i !== undefined) o.italic = i;
      if (u) o.underline = u !== "none";
      if (strike) o.strike = strike !== "noStrike";
      if (cap) { o.caps = cap === "all"; o.smallCaps = cap === "small"; }
      if (base) o.rise = base > 0 ? "super" : "sub";
      const c = colour(kid(e, "solidFill")) ?? colour(kid(e, "gradFill", "gsLst", "gs")), back = colour(kid(e, "highlight")), face = attr(kid(e, "latin"), "typeface");
      if (c) o.color = c.hex;
      if (back) o.background = back.hex;
      if (face) o.font = font(face);
      return o;
    }
    function level(e: Element | undefined): Level {
      const p: Partial<ParaProps> = {}, algn = attr(e, "algn"), left = attr(e, "marL"), first = attr(e, "indent"), rtl = yes(attr(e, "rtl"));
      if (algn) p.align = algn === "ctr" ? "center" : algn === "r" ? "right" : algn.startsWith("just") || algn === "dist" ? "justify" : "left";
      if (left !== undefined) p.left = pt(left);
      if (first !== undefined) p.first = pt(first);
      if (rtl !== undefined) p.rtl = rtl;
      const space = (n: string) => { const x = kid(e, n), pts = num(attr(kid(x, "spcPts"), "val")), pct = num(attr(kid(x, "spcPct"), "val")); return pts !== undefined ? { points: pts / 100 } : pct !== undefined ? { times: pct / 100000 } : undefined; };
      const ln = space("lnSpc"), before = space("spcBef"), after = space("spcAft");
      if (ln) p.line = ln.points !== undefined ? { kind: "exact", value: ln.points } : { kind: "auto", value: ln.times! };
      // Space given as a share of the text size is kept negative until the size is known.
      if (before) p.before = before.points ?? -before.times!;
      if (after) p.after = after.points ?? -after.times!;
      const tabs = kids(kid(e, "tabLst"), "tab").map(t => ({ at: pt(attr(t, "pos")), align: attr(t, "algn") === "r" ? "right" as const : attr(t, "algn") === "ctr" ? "center" as const : "left" as const, dots: false }));
      if (tabs.length) p.tabs = tabs;
      const out: Level = { p, r: run(kid(e, "defRPr")) }, ch = kid(e, "buChar"), auto = kid(e, "buAutoNum"), c = colour(kid(e, "buClr")), pct = num(attr(kid(e, "buSzPct"), "val"));
      if (kid(e, "buNone")) out.bullet = { none: true };
      else if (ch) { const s = attr(ch, "char") ?? "•"; out.bullet = { char: /wingdings|symbol|webdings/i.test(attr(kid(e, "buFont"), "typeface") ?? "") ? SYMBOL[s] ?? "•" : s }; }
      else if (kid(e, "buBlip")) out.bullet = { char: "•" };
      else if (auto) out.bullet = { auto: attr(auto, "type") ?? "arabicPeriod", start: num(attr(auto, "startAt")) ?? 1 };
      if (c || pct) out.bullet = { ...out.bullet, ...(c ? { color: c.hex } : {}), ...(pct ? { size: pct / 100000 } : {}) };
      return out;
    }
    const levels = (list: Element | undefined, n: number) => [level(kid(list, "defPPr")), level(kid(list, `lvl${n + 1}pPr`))];
    const join = (all: Level[]): Level => ({
      p: Object.assign({}, ...all.map(l => l.p)) as Partial<ParaProps>, r: Object.assign({}, ...all.map(l => l.r)) as Partial<RunProps>,
      bullet: all.reduce<Level["bullet"]>((a, l) => !l.bullet ? a : l.bullet.none ? { none: true } : l.bullet.char || l.bullet.auto ? { ...(a?.color ? { color: a.color } : {}), ...(a?.size ? { size: a.size } : {}), ...l.bullet } : { ...a, ...l.bullet }, undefined),
    });
    function paragraphs(body: Element | undefined, lists: (Element | string | undefined)[], from: Part, scale: number, tighter: number): Block[] {
      const counts: number[] = [];
      return kids(body, "p").map((p, index): Para => {
        const ppr = kid(p, "pPr"), n = Math.min(8, num(attr(ppr, "lvl")) ?? 0);
        const s = join([...lists.flatMap(l => typeof l === "string" ? [{ p: {}, r: { color: l } }] : levels(l, n)), level(ppr)]);
        const plain: RunProps = { ...BASE_RUN, size: 18, font: theme.minor, ...s.r };
        const sized = (r: RunProps) => ({ ...r, size: Math.max(1, r.size * scale) });
        const items: Inline[] = [];
        for (const r of p.children) {
          const own = kid(r, "rPr"), props = sized({ ...plain, ...run(own) });
          if (r.localName === "br") { items.push({ t: "br", props }); continue; }
          if (r.localName !== "r" && r.localName !== "fld") continue;
          const link = from.rels[attr(kid(own, "hlinkClick"), "id") ?? ""], href = link?.external && /^(https?|mailto|tel):/i.test(link.target) ? link.target : undefined;
          if (href) { props.underline = true; props.color = theme.colours[map.hlink ?? "hlink"] ?? "0000FF"; }
          (kid(r, "t")?.textContent ?? "").split(/([\t\v])/).forEach(t => { if (t === "\t") items.push({ t: "tab", props }); else if (t === "\v") items.push({ t: "br", props }); else if (t) items.push({ t: "text", text: t, props, ...(href ? { href } : {}) }); });
        }
        const first = items.find(i => i.t === "text") as Extract<Inline, { t: "text" }> | undefined, mark = first?.props ?? sized({ ...plain, ...run(kid(p, "endParaRPr")) });
        const space = (v: number | undefined) => v === undefined ? 0 : (v < 0 ? -v * mark.size * 1.2 : v * scale);
        const props: ParaProps = { ...BASE_PARA, ...s.p, before: index ? space(s.p.before) : 0, after: space(s.p.after) };
        if (props.line.kind === "auto") props.line = { kind: "auto", value: Math.max(0.5, props.line.value - tighter) };
        else props.line = { ...props.line, value: props.line.value * scale };
        const b = s.bullet;
        counts.length = Math.min(counts.length, n + 1);
        if (!b?.auto) counts.length = Math.min(counts.length, n);
        let label: Para["label"];
        if (first && b && !b.none && (b.char || b.auto)) {
          let t = b.char ?? "";
          if (b.auto) {
            counts[n] = counts[n] === undefined ? b.start ?? 1 : counts[n]! + 1;
            t = formatNumber(counts[n]!, AUTO.find(([re]) => re.test(b.auto!))?.[1] ?? "decimal");
            t = /ParenBoth$/.test(b.auto) ? `(${t})` : /ParenR$/.test(b.auto) ? `${t})` : /Plain$/.test(b.auto) ? t : `${t}.`;
          }
          label = { text: t, props: { ...mark, underline: false, strike: false, ...(b.color ? { color: b.color } : {}), ...(b.size ? { size: mark.size * b.size } : {}) } };
        } else if (!label && props.first < 0 && (!b || b.none)) props.first = Math.max(props.first, -props.left);
        return { t: "para", style: "", props, items, mark, ...(label ? { label } : {}) };
      });
    }

    // -- Shapes
    const spot = (x: Element | undefined): Place | undefined => {
      const off = kid(x, "off"), ext = kid(x, "ext");
      return off && ext ? { x: pt(attr(off, "x")), y: pt(attr(off, "y")), w: pt(attr(ext, "cx")), h: pt(attr(ext, "cy")), rot: (num(attr(x, "rot")) ?? 0) / 60000, flipH: !!yes(attr(x, "flipH")), flipV: !!yes(attr(x, "flipV")) } : undefined;
    };
    const within = (p: Place, f: Frame): Place => ({ ...p, x: p.x * f.sx + f.dx, y: p.y * f.sy + f.dy, w: p.w * f.sx, h: p.h * f.sy });
    const holder = (e: Element) => kid(e.children[0], "nvPr", "ph");
    const TITLES = /^(title|ctrTitle)$/, BODY = /^(body|obj|subTitle|)$/;
    /** The same placeholder on the layout or master. */
    const same = (p: Part | undefined, ph: Element | undefined, onMaster: boolean) => {
      if (!ph) return undefined;
      const type = attr(ph, "type") ?? "", idx = attr(ph, "idx");
      const all = kids(kid(p?.root, "cSld", "spTree")).flatMap(e => { const h = holder(e); return h ? [{ e, type: attr(h, "type") ?? "", idx: attr(h, "idx") }] : []; });
      const alike = (a: string) => a === type || (TITLES.test(a) && TITLES.test(type)) || (onMaster && a === "body" && BODY.test(type));
      return ((!onMaster && idx !== undefined && all.find(h => h.idx === idx)) || all.find(h => alike(h.type)))?.e;
    };
    const txStyles = kid(master?.root, "txStyles"), out: Shape[] = [];
    let title = "";

    function shape(e: Element, from: Part, frame: Frame, group: Shape["fill"] | null | undefined): void {
      const ph = holder(e), type = attr(ph, "type") ?? "";
      const up = ph ? from === self ? [same(layout, ph, false), same(master, ph, true)] : from === layout ? [same(master, ph, true)] : [] : [];
      if (up[0] && !up[1] && from === self) { const h = holder(up[0]); up[1] = same(master, h, true); }
      const chain = [e, ...up].filter((x): x is Element => !!x), pr = chain.map(x => kid(x, "spPr"));
      const placed = pr.map(x => spot(kid(x, "xfrm"))).find(Boolean);
      if (!placed) return;
      const at = within(placed, frame), style = kid(e, "style"), own = pr[0];
      const first = <T,>(get: (x: Element | undefined) => T | undefined) => { for (const x of pr) { const v = get(x); if (v !== undefined) return v; } return undefined; };
      let f = first(x => fill(x, from, undefined, group));
      const ref = kid(style, "fillRef"), refIdx = Number(attr(ref, "idx") ?? 0);
      if (f === undefined && refIdx > 0) { const c = colour(ref); f = (theme.fills[refIdx - 1] && fill(theme.fills[refIdx - 1], from, c)) ?? (c ? { stops: [{ at: 0, ...c }] } : undefined); }
      const l = first(x => kid(x, "ln") ? line(x, from, style) ?? (fill(kid(x, "ln"), from) === null ? null : undefined) : undefined) ?? (kid(own, "ln", "noFill") ? undefined : line(own, from, style));
      const body = kid(e, "txBody"), bodies = chain.map(x => kid(x, "txBody", "bodyPr"));
      const setting = (n: string) => bodies.map(b => attr(b, n)).find(v => v !== undefined);
      const pad = (n: string, d: number) => { const v = setting(n); return v === undefined ? d : pt(v); };
      const s: Shape = { ...at };
      const geometry = pr.find(x => kid(x, "prstGeom") || kid(x, "custGeom")), preset = kid(geometry, "prstGeom");
      if (f || l) {
        if (f) s.fill = f;
        if (l) s.line = l;
        const custom = kid(geometry, "custGeom");
        s.path = (custom && customPath(custom, at.w, at.h)) || presetPath(attr(preset, "prst") ?? "rect", at.w, at.h, Object.fromEntries(kids(kid(preset, "avLst")).map(g => [attr(g, "name") ?? "", Number((attr(g, "fmla") ?? "").replace("val ", ""))])));
      }
      if (body && kids(body, "p").some(p => (p.textContent ?? "").trim())) {
        const fit = kid(bodies[0], "normAutofit"), scale = (num(attr(fit, "fontScale")) ?? 100000) / 100000, tighter = (num(attr(fit, "lnSpcReduction")) ?? 0) / 100000;
        const kind = TITLES.test(type) ? "titleStyle" : ph && (BODY.test(type) || /^(tbl|chart|dgm|pic|media|clipArt)$/.test(type)) ? "bodyStyle" : "otherStyle";
        const c = colour(kid(style, "fontRef"));
        const lists = [kid(main!.root, "defaultTextStyle"), kid(txStyles, kind), c?.hex, ...[...chain].reverse().map(x => kid(x, "txBody", "lstStyle"))];
        s.blocks = paragraphs(body, lists, from, scale, tighter);
        const [it, ir, ib, il] = textInset(attr(preset, "prst") ?? "rect", at.w, at.h);
        s.pad = [pad("tIns", 3.6) + it, pad("rIns", 7.2) + ir, pad("bIns", 3.6) + ib, pad("lIns", 7.2) + il];
        const anchor = setting("anchor");
        s.valign = anchor === "ctr" ? "center" : anchor === "b" ? "bottom" : "top";
        if (setting("wrap") === "none") s.noWrap = true;
        const vert = setting("vert");
        if (vert === "vert" || vert === "eaVert") s.turn = 90; else if (vert === "vert270") s.turn = 270;
        const columns = Number(setting("numCol") ?? 1); if (columns > 1) s.columns = Math.min(4, columns);
        if (TITLES.test(type) && from === self && !title) title = kids(body, "p").map(p => [...p.children].map(r => kid(r, "t")?.textContent ?? " ").join("")).join(" ").replace(/\s+/g, " ").trim();
      }
      if (s.path || s.blocks) out.push(s);
    }
    function customPath(g: Element, w: number, h: number): string | undefined {
      let d = "";
      for (const p of kids(kid(g, "pathLst"), "path")) {
        const kx = w / (Number(attr(p, "w")) || w * 12700), ky = h / (Number(attr(p, "h")) || h * 12700);
        let x = 0, y = 0;
        for (const c of p.children) {
          const pts = kids(c, "pt").flatMap(q => [Number(attr(q, "x")) * kx, Number(attr(q, "y")) * ky]);
          if (pts.some(v => !Number.isFinite(v))) return undefined;
          if (c.localName === "close") d += "Z";
          else if (c.localName === "arcTo") {
            const [rx, ry, st, sw] = ["wR", "hR", "stAng", "swAng"].map(k => Number(attr(c, k))) as [number, number, number, number];
            if (![rx, ry, st, sw].every(Number.isFinite)) return undefined;
            const a = rx * kx, b = ry * ky, from = st / 60000 * Math.PI / 180, cx = x - a * Math.cos(from), cy = y - b * Math.sin(from);
            const half = sw / 2; // two halves, so a full circle works too
            for (const k of [1, 2]) { const t = from + half * k / 60000 * Math.PI / 180; x = cx + a * Math.cos(t); y = cy + b * Math.sin(t); d += `A${a} ${b} 0 ${Math.abs(half) > 10800000 ? 1 : 0} ${sw > 0 ? 1 : 0} ${x} ${y}`; }
          } else {
            const op = { moveTo: "M", lnTo: "L", cubicBezTo: "C", quadBezTo: "Q" }[c.localName];
            if (!op) continue;
            d += `${op}${pts.join(" ")}`; [x, y] = pts.slice(-2) as [number, number];
          }
        }
      }
      return d || undefined;
    }
    function table(t: Element, from: Part): Table {
      const widths = kids(kid(t, "tblGrid"), "gridCol").map(c => pt(attr(c, "w"))), pr = kid(t, "tblPr"), banded = yes(attr(pr, "bandRow")), headed = yes(attr(pr, "firstRow"));
      const plain = kid(pr, "tableStyleId")?.textContent === "{2D5ABB26-0587-4C30-8999-92F81FD0307C}", accent = theme.colours.accent1 ?? "4472C4", grid: Line = { width: 0.75, color: "FFFFFF" };
      const rows = kids(t, "tr").map((r, ri): Table["rows"][number] => {
        let col = 0;
        return { header: false, minHeight: pt(attr(r, "h")), exact: false, cells: kids(r, "tc").flatMap(c => {
          const at = col++;
          if (yes(attr(c, "hMerge"))) return [];
          const tc = kid(c, "tcPr"), own = fill(tc, from), head = !!headed && ri === 0, styled = !plain && !!pr && own === undefined;
          const shade = own?.stops[0]?.hex ?? (styled ? head ? accent : modify(accent, parse(`<a><tint val="${banded && (ri - (headed ? 1 : 0)) % 2 === 0 ? 40000 : 20000}"/></a>`).documentElement).hex : undefined);
          const edge = (n: string): Line | undefined => { const ln = kid(tc, n), v = ln && fill(ln, from); return v?.stops[0] ? { width: pt(attr(ln, "w")) || 1, color: v.stops[0].hex } : v === null || plain ? undefined : grid; };
          const edges: Edges = {}; for (const [k, n] of [["left", "lnL"], ["right", "lnR"], ["top", "lnT"], ["bottom", "lnB"]] as const) { const v = edge(n); if (v) edges[k] = v; }
          const pad = (n: string, d: number) => attr(tc, n) === undefined ? d : pt(attr(tc, n)), anchor = attr(tc, "anchor");
          return [{ blocks: paragraphs(kid(c, "txBody"), [kid(main!.root, "defaultTextStyle"), kid(txStyles, "otherStyle")], from, 1, 0).map(b => { if (head && styled && b.t === "para") for (const i of b.items) if ("props" in i) { i.props.bold = true; if (i.props.color === undefined || i.props.color === theme.colours[map.tx1 ?? "dk1"]) i.props.color = theme.colours.lt1 ?? "FFFFFF"; } return b; }),
            span: num(attr(c, "gridSpan")) ?? 1, rows: yes(attr(c, "vMerge")) ? 0 : num(attr(c, "rowSpan")) ?? 1, col: at, ...(shade ? { shade } : {}), edges, valign: anchor === "ctr" ? "center" as const : anchor === "b" ? "bottom" as const : "top" as const,
            pad: [pad("marT", 3.6), pad("marR", 7.2), pad("marB", 3.6), pad("marL", 7.2)] as [number, number, number, number] }];
        }) };
      });
      return { t: "table", widths, rows, align: "left", indent: 0 };
    }
    function tree(list: Element[], from: Part, frame: Frame, inherited: boolean, group?: Shape["fill"] | null): void {
      for (const e of list) {
        if (e.localName === "AlternateContent") {
          // The newer drawing where we know its kind, otherwise the picture saved for older versions.
          const choice = kid(e, "Choice"), known = choice?.children[0];
          tree(kids(known && /^(sp|pic|grpSp|cxnSp)$/.test(known.localName) ? choice : kid(e, "Fallback") ?? choice), from, frame, inherited, group);
          continue;
        }
        if (yes(attr(kid(e.children[0], "cNvPr"), "hidden")) || (inherited && holder(e))) continue;
        if (e.localName === "sp" || e.localName === "cxnSp") {
          const moved = kid(e, "txXfrm");
          // SmartArt keeps the text's own place apart from its shape's.
          if (moved && kid(e, "txBody")) {
            const n = out.length; shape(e, from, frame, group); const s = out[n], p = spot(moved);
            if (s?.blocks && p) { const { blocks, pad, valign, noWrap, turn, ...box } = s; out[n] = box; out.push({ ...within(p, frame), blocks, ...(pad ? { pad } : {}), ...(valign ? { valign } : {}), ...(noWrap ? { noWrap } : {}), ...(turn ? { turn } : {}) }); }
          } else shape(e, from, frame, group);
        } else if (e.localName === "pic") {
          const ph = holder(e), x = [e, ...(from === self ? [same(layout, ph, false), same(master, ph, true)] : [])].map(y => spot(kid(y, "spPr", "xfrm"))).find(Boolean), p = picture(kid(e, "blipFill"), from);
          if (!x) continue;
          if (!p) { warnings.add("Some pictures are linked or in a format browsers can't show, and were left out."); continue; }
          const at = within(x, frame), l = line(kid(e, "spPr"), from, kid(e, "style")), geom = attr(kid(e, "spPr", "prstGeom"), "prst") ?? "rect";
          p.alt = attr(kid(e.children[0], "cNvPr"), "descr") ?? "";
          out.push({ ...at, fill: { stops: [], picture: p }, path: presetPath(geom, at.w, at.h, {}), ...(l ? { line: l } : {}) });
          if (kid(e.children[0], "nvPr", "videoFile") || kid(e.children[0], "nvPr", "audioFile")) warnings.add("Videos and sounds become a still picture.");
        } else if (e.localName === "grpSp") {
          const x = kid(e, "grpSpPr", "xfrm"), p = spot(x), co = kid(x, "chOff"), ce = kid(x, "chExt");
          const g = fill(kid(e, "grpSpPr"), from, undefined, group);
          if (!p) { tree(kids(e).slice(2), from, frame, inherited, g); continue; }
          const cw = pt(attr(ce, "cx")) || p.w, ch = pt(attr(ce, "cy")) || p.h, sx = cw ? p.w / cw : 1, sy = ch ? p.h / ch : 1, n = out.length;
          tree(kids(e).slice(2), from, { sx: frame.sx * sx, sy: frame.sy * sy, dx: frame.dx + frame.sx * (p.x - pt(attr(co, "x")) * sx), dy: frame.dy + frame.sy * (p.y - pt(attr(co, "y")) * sy) }, inherited, g);
          if (p.rot || p.flipH || p.flipV) {
            const c = within(p, frame), cx = c.x + c.w / 2, cy = c.y + c.h / 2, a = p.rot * Math.PI / 180;
            for (const s of out.slice(n)) {
              let mx = s.x + s.w / 2 - cx, my = s.y + s.h / 2 - cy;
              if (p.flipH) { mx = -mx; s.flipH = !s.flipH; s.rot = -(s.rot ?? 0); }
              if (p.flipV) { my = -my; s.flipV = !s.flipV; s.rot = -(s.rot ?? 0); }
              s.x = cx + mx * Math.cos(a) - my * Math.sin(a) - s.w / 2; s.y = cy + mx * Math.sin(a) + my * Math.cos(a) - s.h / 2; s.rot = (s.rot ?? 0) + p.rot;
            }
          }
        } else if (e.localName === "graphicFrame") {
          const x = spot(kid(e, "xfrm")) ?? [same(layout, holder(e), false), same(master, holder(e), true)].map(y => spot(kid(y, "spPr", "xfrm"))).find(Boolean), data = kid(e, "graphic", "graphicData"), what = data?.children[0];
          if (!x || !what) continue;
          if (what.localName === "tbl") out.push({ ...within(x, frame), blocks: [table(what, from)], pad: [0, 0, 0, 0] });
          else if (what.localName === "relIds") {
            const drawings = Object.values(from.rels).filter(r => r.type === "diagramDrawing"), index = Number(/(\d+)\.xml$/.exec(from.rels[attr(what, "dm") ?? ""]?.target ?? "")?.[1]);
            const d = part((drawings.find(r => Number(/(\d+)\.xml$/.exec(r.target)?.[1]) === index) ?? (drawings.length === 1 ? drawings[0] : undefined))?.target), at = within(x, frame);
            if (d) tree(kids(kid(d.root, "spTree")), d, { sx: frame.sx, sy: frame.sy, dx: at.x, dy: at.y }, false);
            else warnings.add("Some SmartArt was left out. In PowerPoint, save the file again and retry.");
          } else {
            const pic = [...what.getElementsByTagNameNS("*", "pic")][0];
            if (pic) tree([pic], from, frame, false);
            else warnings.add(what.localName === "chart" || /chart/i.test(attr(data, "uri") ?? "") ? "Charts were left out. In PowerPoint, paste a chart as a picture to keep it." : "Some embedded objects were left out.");
          }
        }
      }
    }

    const whole: Frame = { sx: 1, sy: 1, dx: 0, dy: 0 };
    for (const p of [self, layout, master]) {
      const bg = kid(p?.root, "cSld", "bg"); if (!bg || !p) continue;
      const ref = kid(bg, "bgRef"), idx = Number(attr(ref, "idx") ?? 0), c = colour(ref);
      const f = ref ? (idx > 1000 ? fill(theme.fills[idx - 1001 + 3], master ?? p, c) : undefined) ?? (c ? { stops: [{ at: 0, ...c }] } : undefined) : fill(kid(bg, "bgPr"), p);
      if (f) out.push({ x: 0, y: 0, w: W, h: H, fill: f, path: presetPath("rect", W, H, {}) });
      break;
    }
    const showMaster = yes(attr(self.root, "showMasterSp")) !== false;
    if (master && showMaster && yes(attr(layout?.root, "showMasterSp")) !== false) tree(kids(kid(master.root, "cSld", "spTree")).slice(2), master, whole, true);
    if (layout && showMaster) tree(kids(kid(layout.root, "cSld", "spTree")).slice(2), layout, whole, true);
    tree(kids(kid(self.root, "cSld", "spTree")).slice(2), self, whole, false);
    return { page: { w: W, h: H, top: 0, right: 0, bottom: 0, left: 0, header: 0, footer: 0 }, newPage: true, blocks: [], shapes: out, ...(title ? { bookmark: title } : {}) };
  }

  const slides = kids(kid(main.root, "sldIdLst"), "sldId").map(e => { const id = [...e.attributes].find(a => a.localName === "id" && a.name !== "id")?.value; return part(main.rels[id ?? ""]?.target); });
  const sections = slides.flatMap(s => { const r = s && slide(s); return r ? [r] : []; }), hidden = slides.filter(s => attr(s?.root, "show") === "0").length;
  if (!sections.length) throw new DocxError("This presentation has no slides to show.");
  if (hidden) warnings.add(`${hidden} hidden slide${hidden === 1 ? " was" : "s were"} left out.`);
  const core = part("docProps/core.xml")?.root;
  return { sections, notes: [], warnings: [...warnings], title: kid(core, "title")?.textContent ?? "", author: kid(core, "creator")?.textContent ?? "", addSpacing: true };
}
