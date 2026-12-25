/** Reads Rich Text Format by writing it as plain HTML with inline styles, then typesetting that. */
import { DocxError, type Block, type PageSetup, type Parts } from "./docx";
import type { DomEnv, Read } from "./epub";
import { docOf, readHtml, webLink } from "./html-doc";
import { escape } from "./odt";

interface Char { b: boolean; i: boolean; ul: boolean; strike: boolean; caps: boolean; scaps: boolean; hidden: boolean; fs: number; f: number; cf: number; cb: number; rise: "" | "super" | "sub" }
interface ParaFmt { align: string; li: number; ri: number; fi: number; sb: number; sa: number; sl: number; mult: boolean; intbl: boolean; rtl: boolean; breakBefore: boolean; keep: boolean; level: number; tabs: string[] }
interface State { ch: Char; p: ParaFmt; dest: string; uc: number }

const CHARSETS: Record<number, string> = { 0: "windows-1252", 77: "macintosh", 128: "shift_jis", 129: "euc-kr", 134: "gbk", 136: "big5", 161: "windows-1253", 162: "windows-1254", 163: "windows-1258", 177: "windows-1255", 178: "windows-1256", 186: "windows-1257", 204: "windows-1251", 222: "windows-874", 238: "windows-1250" };
const SPECIAL: Record<string, string> = { emdash: "—", endash: "–", bullet: "•", lquote: "‘", rquote: "’", ldblquote: "“", rdblquote: "”", emspace: "\u2003", enspace: "\u2002", qmspace: "\u2005", zwj: "\u200D", zwnj: "\u200C", ltrmark: "", rtlmark: "" };
/** Groups whose text isn't part of the page. */
const IGNORE = new Set(["stylesheet", "listtable", "listoverridetable", "revtbl", "rsidtbl", "generator", "info", "themedata", "colorschememapping", "datastore", "latentstyles", "xmlnstbl", "nonshppict", "object", "filetbl", "bkmkend", "atnid", "atnauthor", "annotation", "atrfstart", "atrfend", "atnref", "atndate", "atnparent", "tc", "xe", "pgdsctbl", "mmathPr", "wgrffmtfilter", "ftnsep", "ftnsepc", "ftncn", "aftnsep", "aftnsepc", "aftncn", "headerl", "headerf", "footerl", "footerf", "falt", "panose", "fontemb", "pnseclvl", "listpicture", "sp", "objdata", "picprop", "blipuid", "userprops", "passwordhash", "do"]);
const CH: Char = { b: false, i: false, ul: false, strike: false, caps: false, scaps: false, hidden: false, fs: 24, f: 0, cf: 0, cb: 0, rise: "" };
const PF: ParaFmt = { align: "left", li: 0, ri: 0, fi: 0, sb: 0, sa: 0, sl: 0, mult: true, intbl: false, rtl: false, breakBefore: false, keep: false, level: 0, tabs: [] };
const tw = (n: number) => n / 20;

export function readRtf(bytes: Uint8Array, dom: DomEnv): Read {
  // RTF is ASCII with escapes; Latin-1 keeps any stray high bytes one to one.
  const src = Array.from({ length: Math.ceil(bytes.length / 32768) }, (_, i) => String.fromCharCode(...bytes.subarray(i * 32768, (i + 1) * 32768))).join("");
  if (!/^\s*\{\\rtf/.test(src)) throw new DocxError("This isn't a Rich Text (.rtf) file.");
  const parts: Parts = {}, fonts = new Map<number, { name: string; charset: string }>(), colors: (string | undefined)[] = [], warnings = new Set<string>();
  let codepage = "windows-1252", deff = 0, pics = 0, unsupported = 0;
  const page: PageSetup = { w: 612, h: 792, top: 72, right: 90, bottom: 72, left: 90, header: 36, footer: 36 };

  interface Out { html: string; para: string; cells: string[]; ends: number[]; cell: string; rowOpen: boolean }
  const fresh = (): Out => ({ html: "", para: "", cells: [], ends: [], cell: "", rowOpen: false });
  const body = fresh(), extra: Record<string, Out> = {}, notes: string[] = [];
  let out = body;
  let st: State = { ch: { ...CH }, p: { ...PF }, dest: "", uc: 1 };
  const stack: { st: State; out: Out; close?: () => void }[] = [];
  let hexBytes: number[] = [], skip = 0, buffer = "", fontNow = 0, breakNext = false;
  const tables: Record<string, string> = {};
  let color = { r: 0, g: 0, b: 0, set: false }, pic = { kind: "", w: 0, h: 0, sx: 100, sy: 100, hex: [] as string[] };
  let tab = { align: "", dots: "" };
  let link: string | undefined, startOfGroup = false, starred = false;

  const span = (text: string) => {
    const c = st.ch;
    if (c.hidden || !text) return "";
    const css = [`font-size:${c.fs / 2}pt`, `font-family:${(fonts.get(c.f)?.name ?? "").replace(/[;"<>&:]/g, "")}`];
    if (c.b) css.push("font-weight:bold"); if (c.i) css.push("font-style:italic");
    if (c.ul || c.strike) css.push(`text-decoration:${c.ul ? "underline " : ""}${c.strike ? "line-through" : ""}`);
    if (c.caps) css.push("text-transform:uppercase"); if (c.scaps) css.push("font-variant:small-caps");
    if (colors[c.cf]) css.push(`color:${colors[c.cf]}`); if (c.cb && colors[c.cb]) css.push(`background-color:${colors[c.cb]}`);
    if (c.rise) css.push(`vertical-align:${c.rise}`);
    // Runs of spaces are kept, as RTF means them.
    const t = escape(text).replace(/ {2,}/g, s => "\u00A0".repeat(s.length - 1) + " ");
    const inner = `<span style="${css.join(";")}">${t}</span>`;
    return link ? `<a href="${escape(link)}">${inner}</a>` : inner;
  };
  const put = (text: string) => {
    if (st.dest === "fonttbl") tables.font = (tables.font ?? "") + text;
    else if (st.dest === "fldinst") tables.inst = (tables.inst ?? "") + text;
    else if (st.dest === "bkmkstart") tables.mark = (tables.mark ?? "") + text;
    else if (st.dest === "title") tables.title = (tables.title ?? "") + text;
    else if (!st.dest) buffer += text;
  };
  const flushText = () => { if (buffer) { const t = buffer; buffer = ""; out.para += span(t); } };
  const flushHex = () => {
    if (!hexBytes.length) return;
    const set = (st.dest === "fonttbl" ? fonts.get(fontNow) : fonts.get(st.ch.f))?.charset ?? codepage, b = Uint8Array.from(hexBytes);
    hexBytes = [];
    let t: string;
    try { t = new TextDecoder(set).decode(b); } catch { t = new TextDecoder("windows-1252").decode(b); }
    put(t);
  };
  const raw = (html: string) => { flushText(); if (!st.dest && !st.ch.hidden) out.para += html; };

  const paragraph = () => {
    flushText();
    const p = st.p;
    const lh = p.sl ? p.mult ? `line-height:${Math.abs(p.sl) / 240 * 1.15};` : `line-height:${tw(Math.abs(p.sl))}pt;` : "";
    const css = `margin:${tw(p.sb)}pt ${tw(p.ri)}pt ${tw(p.sa)}pt ${tw(p.li)}pt;text-indent:${tw(p.fi)}pt;text-align:${p.align};${lh}${p.rtl ? "direction:rtl;" : ""}${p.keep ? "page-break-after:avoid;" : ""}${p.breakBefore || breakNext ? "page-break-before:always;" : ""}`;
    breakNext = false;
    const html = `<div style="${css}"${p.level ? ` data-level="${p.level}"` : ""}${p.tabs.length ? ` data-tabs-page data-tabs="${p.tabs.join()}"` : ""}>${out.para || `<span style="font-size:${st.ch.fs / 2}pt">\u00A0</span>`}</div>`;
    out.para = "";
    if (p.intbl) out.cell += html; else { closeTable(); out.html += html; }
  };
  const closeTable = () => { if (out.rowOpen) { out.html += "</table>"; out.rowOpen = false; tables.widths = ""; } };
  const row = () => {
    const widths = out.ends.map((e, i) => Math.max(1, tw(e - (out.ends[i - 1] ?? Math.min(0, out.ends[0]!))))), n = Math.max(out.cells.length, 1);
    const key = widths.slice(0, n).map(w => w.toFixed(1)).join();
    // Rows with other column edges start a new table, so that each keeps its widths.
    if (out.rowOpen && tables.widths !== key) closeTable();
    if (!out.rowOpen) { out.html += `<table data-widths="${key}">`; out.rowOpen = true; tables.widths = key; }
    out.html += `<tr>${out.cells.map(c => `<td>${c}</td>`).join("")}</tr>`;
    out.cells = [];
  };

  const num = (n: number | undefined, or: number) => n ?? or;
  function word(w: string, n: number | undefined): void {
    const on = n !== 0, c = st.ch, p = st.p;
    if (w !== "u" && w !== "'" ) { flushHex(); }
    if (startOfGroup) {
      startOfGroup = false;
      if (IGNORE.has(w)) { st.dest = "skip"; return; }
      if (/^(fonttbl|colortbl|fldinst|bkmkstart|pict)$/.test(w)) {
        flushText(); st.dest = w;
        if (w === "fldinst") tables.inst = ""; if (w === "bkmkstart") tables.mark = "";
        if (w === "pict") { pic = { kind: "", w: 0, h: 0, sx: 100, sy: 100, hex: [] }; stack.at(-1)!.close = picture; }
        if (w === "bkmkstart") stack.at(-1)!.close = () => { const m = tables.mark?.trim(); if (m && st.dest === "bkmkstart") out.para += `<a id="${escape(m)}"></a>`; };
        return;
      }
      if (/^(header|footer|headerr|footerr|footnote)$/.test(w)) {
        flushText();
        const name = w === "footnote" ? "note" : w.slice(0, 6), mine = fresh(), before = stack.at(-1)!;
        out = mine; st.p = { ...PF }; st.ch = { ...st.ch, rise: "" };
        before.close = () => { flushText(); if (mine.para) paragraph(); closeTable(); if (name === "note") notes.push(mine.html); else if (!extra[name]) extra[name] = mine; };
        return;
      }
      if (/^(shppict|fldrslt|field|rtlch|ltrch|listtext|pntext|shp|shpinst|shptxt|sv|shprslt)$/.test(w)) { if (w === "shprslt" || w === "shpinst") st.dest = "skip"; if (w === "shptxt") st.dest = ""; if (w === "field") { flushText(); const old = link; stack.at(-1)!.close = () => { flushText(); link = old; }; } return; }
      if (starred) { st.dest = "skip"; return; }
    }
    if (st.dest === "skip") { if (w === "shptxt") st.dest = ""; return; }
    if (st.dest === "colortbl") { if (w === "red" || w === "green" || w === "blue") { color[w[0] as "r" | "g" | "b"] = num(n, 0); color.set = true; } return; }
    if (st.dest === "fonttbl") { if (w === "f") fontNow = num(n, 0); else if (w === "fcharset") fonts.set(fontNow, { name: fonts.get(fontNow)?.name ?? "", charset: CHARSETS[num(n, 0)] ?? codepage }); return; }
    if (st.dest === "pict") {
      if (w === "pngblip") pic.kind = "png"; else if (w === "jpegblip") pic.kind = "jpg"; else if (/^(emfblip|wmetafile|macpict|dibitmap|wbitmap)$/.test(w)) pic.kind = "other";
      else if (w === "picwgoal") pic.w = tw(num(n, 0)); else if (w === "pichgoal") pic.h = tw(num(n, 0)); else if (w === "picscalex") pic.sx = num(n, 100); else if (w === "picscaley") pic.sy = num(n, 100);
      return;
    }
    if (w === "u") { flushHex(); put(String.fromCharCode((num(n, 0) + 65536) % 65536)); skip = st.uc; return; }
    if (SPECIAL[w] !== undefined) { put(SPECIAL[w]!); return; }
    // Formatting changes apply from here on, so write out what came before.
    flushText();
    switch (w) {
      case "ansicpg": codepage = num(n, 1252) === 65001 ? "utf-8" : num(n, 1252) === 932 ? "shift_jis" : num(n, 1252) === 936 ? "gbk" : num(n, 1252) === 949 ? "euc-kr" : num(n, 1252) === 950 ? "big5" : `windows-${num(n, 1252)}`; break;
      case "deff": deff = num(n, 0); c.f = deff; break;
      case "uc": st.uc = num(n, 1); break;
      case "plain": st.ch = { ...CH, f: deff }; break;
      case "b": c.b = on; break; case "i": c.i = on; break; case "strike": case "striked": c.strike = on; break;
      case "ul": case "uld": case "uldb": case "ulw": case "ulth": case "uldash": case "ulwave": c.ul = on; break; case "ulnone": c.ul = false; break;
      case "caps": c.caps = on; break; case "scaps": c.scaps = on; break; case "v": case "deleted": c.hidden = on; break;
      case "super": c.rise = on ? "super" : ""; break; case "sub": c.rise = on ? "sub" : ""; break; case "nosupersub": c.rise = ""; break;
      case "fs": c.fs = Math.min(400, Math.max(4, num(n, 24))); break; case "f": c.f = num(n, 0); break; case "cf": c.cf = num(n, 0); break;
      case "highlight": case "cb": case "chcbpat": c.cb = num(n, 0); break;
      case "pard": st.p = { ...PF }; break; case "par": case "sect": paragraph(); if (w === "sect") breakNext = true; break;
      case "line": raw("<br>"); break; case "tab": raw("<x-tab></x-tab>"); break;
      case "page": if (out.para) paragraph(); breakNext = true; break; case "pagebb": p.breakBefore = on; break;
      case "ql": p.align = "left"; break; case "qr": p.align = "right"; break; case "qc": p.align = "center"; break; case "qj": case "qd": p.align = "justify"; break;
      case "li": case "lin": p.li = num(n, 0); break; case "ri": case "rin": p.ri = num(n, 0); break; case "fi": p.fi = num(n, 0); break; case "sb": p.sb = num(n, 0); break; case "sa": p.sa = num(n, 0); break;
      case "sl": p.sl = num(n, 0); break; case "slmult": p.mult = on; break; case "tqr": case "tqc": case "tldot": tab[w === "tldot" ? "dots" : "align"] = w; break;
      case "tx": p.tabs = [...p.tabs, `${tw(num(n, 0))}:${tab.align === "tqr" ? "right" : tab.align === "tqc" ? "center" : "left"}:${tab.dots ? 1 : 0}`]; tab = { align: "", dots: "" }; break;
      case "keepn": p.keep = on; break; case "rtlpar": p.rtl = true; break; case "ltrpar": p.rtl = false; break;
      case "outlinelevel": p.level = num(n, 0) + 1; break;
      case "intbl": p.intbl = on; break; case "trowd": out.ends = []; break; case "cellx": if (out.ends.length < 200) out.ends.push(num(n, 0)); break;
      case "cell": case "nestcell": { const was = p.intbl; p.intbl = true; if (out.para || !out.cell) paragraph(); else flushText(); p.intbl = was; out.cells.push(out.cell); out.cell = ""; break; }
      case "row": row(); break;
      case "chpgn": raw("<x-page></x-page>"); break;
      case "chftn": raw(`<sup>${notes.length + 1}</sup>`); break;
      case "paperw": page.w = tw(num(n, 12240)); break; case "paperh": page.h = tw(num(n, 15840)); break;
      case "margl": page.left = tw(num(n, 1800)); break; case "margr": page.right = tw(num(n, 1800)); break; case "margt": page.top = tw(Math.abs(num(n, 1440))); break; case "margb": page.bottom = tw(Math.abs(num(n, 1440))); break;
      case "headery": page.header = tw(num(n, 720)); break; case "footery": page.footer = tw(num(n, 720)); break;
    }
  }
  const picture = () => {
    if (st.dest !== "pict") return;
    if (pic.kind === "other" || !pic.kind) { unsupported++; return; }
    const hex = pic.hex.join(""), b = new Uint8Array(hex.length >> 1);
    for (let i = 0; i < b.length; i++) b[i] = parseInt(hex.substr(i * 2, 2), 16);
    const name = `picture-${++pics}.${pic.kind}`;
    parts[name] = b;
    out.para += `<img src="${name}" style="${pic.w ? `width:${pic.w * pic.sx / 100}pt;` : ""}${pic.h ? `height:${pic.h * pic.sy / 100}pt` : ""}">`;
  };
  const endField = () => {
    const inst = tables.inst?.trim() ?? "", to = /HYPERLINK\s+(?:\\l\s+)?"([^"]+)"/i.exec(inst);
    if (to) link = (/HYPERLINK\s+\\l/i.test(inst) ? "#" : "") + to[1]!;
    else if (/^PAGE\b/i.test(inst)) tables.field = "<x-page></x-page>"; else if (/^NUMPAGES\b/i.test(inst)) tables.field = "<x-pages></x-pages>";
    if (tables.field) { out.para += tables.field; tables.field = ""; tables.drop = "1"; }
  };

  const token = /\\([a-z]+)(-?\d+)? ?|\\'([0-9a-f]{2})|\\([^a-z'])|([{}])|([^\\{}]+)/giy;
  let m: RegExpExecArray | null, at = 0;
  while ((m = token.exec(src))) {
    at = token.lastIndex;
    const [, w, n, hex, sym, brace, text] = m;
    if (brace === "{") { flushHex(); flushText(); if (stack.length > 2000) throw new DocxError("This Rich Text file is damaged and can't be read."); stack.push({ st, out }); st = { ch: { ...st.ch }, p: st.p === undefined ? { ...PF } : { ...st.p }, dest: st.dest, uc: st.uc }; startOfGroup = true; starred = false; skip = 0; continue; }
    if (brace === "}") {
      flushHex(); flushText();
      const top = stack.pop();
      if (!top) break;
      const dest = st.dest;
      top.close?.();
      const inner = st;
      st = top.st; out = top.out;
      if (dest === "fldinst" && st.dest !== "fldinst") endField();
      // Paragraph settings made inside a plain group of text still describe its paragraph.
      else if (!dest && !top.close && inner.p.intbl !== st.p.intbl) st.p = inner.p;
      startOfGroup = false; starred = false; skip = 0;
      if (!stack.length) break;
      continue;
    }
    if (w) { if (skip > 0 && w !== "u") { skip--; continue; }
      const count = n === undefined ? undefined : Number(n);
      if (w === "bin") { token.lastIndex += Math.max(0, count ?? 0); continue; }
      if (w === "fldrslt" && tables.drop) { tables.drop = ""; st.dest = "skip"; startOfGroup = false; continue; }
      word(w, count); starred = false; continue; }
    if (hex) { startOfGroup = false; if (skip > 0) skip--; else if (st.dest !== "skip") hexBytes.push(parseInt(hex, 16)); continue; }
    if (sym) {
      if (sym === "*") { starred = true; continue; }
      startOfGroup = false; flushHex();
      if (skip > 0) { skip--; continue; }
      if (sym === "~") put("\u00A0"); else if (sym === "_") put("-"); else if (sym === "\n" || sym === "\r") { if (!st.dest) paragraph(); } else if (/[\\{}]/.test(sym)) put(sym);
      continue;
    }
    if (text) {
      let t = text.replace(/[\r\n]/g, "");
      if (!t) continue;
      startOfGroup = false; flushHex();
      if (skip > 0) { const cut = Math.min(skip, t.length); t = t.slice(cut); skip -= cut; }
      if (st.dest === "pict") pic.hex.push(t.replace(/[^0-9a-f]/gi, ""));
      else if (st.dest === "colortbl") { for (const c of t) if (c === ";") { colors.push(color.set ? `rgb(${color.r},${color.g},${color.b})` : undefined); color = { r: 0, g: 0, b: 0, set: false }; } }
      else if (st.dest === "fonttbl") { const name = t.replace(/;.*$/, "").trim(); if (name && !fonts.get(fontNow)?.name) fonts.set(fontNow, { name, charset: fonts.get(fontNow)?.charset ?? codepage }); }
      else if (t) put(t);
    }
  }
  if (at < 5) throw new DocxError("This Rich Text file is damaged and can't be read.");
  flushHex(); flushText();
  out = body;
  if (body.para) { st = { ...st, p: { ...st.p, intbl: false } }; paragraph(); }
  if (body.cells.length) row();
  closeTable();

  if (page.w < 144 || page.h < 144) { page.w = 612; page.h = 792; }
  if (unsupported) warnings.add(`${unsupported} picture${unsupported === 1 ? " is" : "s are"} in a Windows drawing format (EMF or WMF) and ${unsupported === 1 ? "was" : "were"} left out.`);
  const o = { avail: Math.max(72, page.w - page.left - page.right), size: 12, font: "Times New Roman", outline: true, anchor: (id: string) => id, picture: (s: string) => parts[s] ? s : undefined, link: (h: string) => h.startsWith("#") ? h : webLink(h) };
  const make = (h: string | undefined): Block[] | undefined => h ? readHtml(dom.parse(`<body>${h}</body>`, "text/html").body, o) : undefined;
  const blocks = make(body.html);
  if (!blocks?.length) throw new DocxError("This document is empty.");
  const header = make(extra.header?.html), footer = make(extra.footer?.html);
  return { parts, model: { ...docOf([{ page, newPage: true, blocks, ...(header ? { header } : {}), ...(footer ? { footer } : {}) }], { warnings: [...warnings], addSpacing: true }), notes: make(notes.join("")) ?? [] } };
}
