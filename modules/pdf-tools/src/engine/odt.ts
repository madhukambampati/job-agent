/** Reads an OpenDocument text (.odt) by writing it as plain HTML with inline styles, then typesetting that. */
import { DocxError, type Block, type PageSetup, type Parts } from "./docx";
import { cssLength } from "./css";
import { parseXml, type DomEnv, type Read } from "./epub";
import { docOf, pageOf, readHtml, webLink } from "./html-doc";

const kids = (e: Element | undefined, name?: string) => [...e?.children ?? []].filter(c => !name || c.localName === name);
const kid = (e: Element | undefined, name: string) => kids(e, name)[0];
const attr = (e: Element | undefined, name: string) => { for (const a of e?.attributes ?? []) if (a.localName === name) return a.value; return undefined; };
const all = (e: Document | Element, name: string) => [...e.getElementsByTagNameNS("*", name)];
export const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const pt = (v: string | undefined) => cssLength(v, 12, 0, 12);

interface OdfStyle { css: string; column?: number; page?: string; tabs?: string }

export function readOdt(parts: Parts, dom: DomEnv): Read {
  const bad = "This OpenDocument file is damaged and can't be read.";
  if (/<(\w+:)?encryption-data/.test(new TextDecoder().decode(parts["META-INF/manifest.xml"] ?? new Uint8Array()))) throw new DocxError("This document is password-protected. Open it, remove the password and save it again first.");
  if (!parts["content.xml"]) throw new DocxError("This isn't an OpenDocument text (.odt).");
  const content = parseXml(parts["content.xml"], dom, bad), styles = parts["styles.xml"] ? parseXml(parts["styles.xml"], dom, bad) : undefined;
  const text = all(content, "body")[0] && kid(all(content, "body")[0], "text");
  if (!text) throw new DocxError("This OpenDocument file isn't a text document. Spreadsheets and presentations aren't supported here.");
  const warnings = new Set<string>();

  const fonts = new Map([...(styles ? all(styles, "font-face") : []), ...all(content, "font-face")].map(f => [attr(f, "name") ?? "", (attr(f, "font-family") ?? "").replace(/["']/g, "")]));
  const table = new Map<string, Element>(), defaults = new Map<string, Element>();
  const lists = new Map<string, Element>();
  // Automatic styles of styles.xml belong to headers and footers, and may share names with those of the text.
  const index = (doc: Document, into: Map<string, Element>) => {
    for (const s of all(doc, "style")) into.set(`${attr(s, "family")}/${attr(s, "name")}`, s);
    for (const s of all(doc, "default-style")) defaults.set(attr(s, "family") ?? "", s);
    for (const l of all(doc, "list-style")) lists.set(attr(l, "name") ?? "", l);
  };
  const head = new Map<string, Element>();
  if (styles) { index(styles, table); index(styles, head); }
  index(content, table);

  function own(s: Element | undefined): string {
    let css = "";
    const t = kid(s, "text-properties"), p = kid(s, "paragraph-properties");
    const put = (name: string, v: string | undefined) => { if (v && !/["<>;]/.test(v)) css += `${name}:${v};`; };
    if (t) {
      for (const n of ["font-size", "font-weight", "font-style", "font-variant", "text-transform", "color"]) put(n, attr(t, n));
      const bg = attr(t, "background-color"); if (bg) put("background-color", bg);
      put("font-family", (fonts.get(attr(t, "font-name") ?? "") || attr(t, "font-family"))?.replace(/["']/g, ""));
      const under = attr(t, "text-underline-style"), strike = attr(t, "text-line-through-style");
      if (under || strike) put("text-decoration", [under && under !== "none" ? "underline" : "", strike && strike !== "none" ? "line-through" : ""].filter(Boolean).join(" ") || "none");
      const pos = attr(t, "text-position"); if (pos) put("vertical-align", /^(super|[1-9])/.test(pos) ? "super" : /^(sub|-)/.test(pos) ? "sub" : "baseline");
      if (attr(t, "display") === "none") put("display", "none");
    }
    if (p) {
      for (const n of ["margin-top", "margin-bottom", "margin-left", "margin-right", "text-indent"]) put(n, attr(p, n) ?? (n.startsWith("margin") ? attr(p, "margin") : undefined));
      put("text-align", attr(p, "text-align")?.replace("start", "left").replace("end", "right"));
      const lh = attr(p, "line-height"); if (lh && /%$/.test(lh)) put("line-height", String(parseFloat(lh) / 100 * 1.15)); else put("line-height", lh);
      if (attr(p, "background-color") !== "transparent") put("background-color", attr(p, "background-color"));
      if (attr(p, "break-before") === "page") put("page-break-before", "always");
      if (attr(p, "break-after") === "page") put("page-break-after", "always");
      if (attr(p, "keep-with-next") === "always") put("page-break-after", "avoid");
      if (/^rl/.test(attr(p, "writing-mode") ?? "")) put("direction", "rtl");
    }
    return css;
  }
  const cache = new Map<Element, OdfStyle>();
  function styleOf(set: Map<string, Element>, family: string, name: string | undefined): OdfStyle {
    const s = name ? set.get(`${family}/${name}`) : undefined;
    if (!s) return { css: family === "paragraph" ? own(defaults.get(family)) : "" };
    const known = cache.get(s);
    if (known) return known;
    cache.set(s, { css: "" }); // a style that names itself as its parent
    const up = attr(s, "parent-style-name"), base = styleOf(set, family, up && up !== name ? up : undefined);
    const col = pt(attr(kid(s, "table-column-properties"), "column-width")), cell = kid(s, "table-cell-properties");
    let css = base.css + own(s);
    if (cell) {
      for (const side of ["top", "right", "bottom", "left"]) css += `border-${side}:${attr(cell, `border-${side}`) ?? attr(cell, "border") ?? "none"};`;
      const bg = attr(cell, "background-color"), va = attr(cell, "vertical-align");
      if (bg && bg !== "transparent") css += `background-color:${bg};`;
      if (va) css += `vertical-align:${va};`;
    }
    const stops = kids(kid(kid(s, "paragraph-properties"), "tab-stops"), "tab-stop").map(t => `${pt(attr(t, "position")) ?? 0}:${attr(t, "type") ?? "left"}:${/dotted/.test(attr(t, "leader-style") ?? "") || attr(t, "leader-text") === "." ? 1 : 0}`).join();
    const tabs = kid(kid(s, "paragraph-properties"), "tab-stops") ? stops : base.tabs;
    const master = attr(s, "master-page-name") || base.page;
    const made: OdfStyle = { css, ...(col ? { column: col } : {}), ...(master ? { page: master } : {}), ...(tabs ? { tabs } : {}) };
    cache.set(s, made);
    return made;
  }

  const notes: string[] = [];
  const css = (s: string) => escape(s.replace(/"/g, ""));

  function inline(e: Element, set: Map<string, Element>): string {
    let out = "";
    for (const n of e.childNodes) {
      if (n.nodeType === 3) { out += escape(n.nodeValue ?? "").replace(/[ \t\r\n]+/g, " "); continue; }
      if (n.nodeType !== 1) continue;
      const c = n as Element;
      switch (c.localName) {
        case "span": out += `<span style="${css(styleOf(set, "text", attr(c, "style-name")).css)}">${inline(c, set)}</span>`; break;
        case "a": out += `<a href="${escape(attr(c, "href") ?? "")}">${inline(c, set)}</a>`; break;
        case "s": out += "\u00A0".repeat(Math.min(200, Number(attr(c, "c") ?? 1) || 1)); break;
        case "tab": out += "<x-tab></x-tab>"; break;
        case "line-break": out += "<br>"; break;
        case "soft-page-break": case "annotation": case "annotation-end": case "tracked-changes": break;
        case "page-number": out += "<x-page></x-page>"; break;
        case "page-count": out += "<x-pages></x-pages>"; break;
        case "bookmark": case "bookmark-start": out += `<a id="${escape(attr(c, "name") ?? "")}"></a>`; break;
        case "note": {
          const mark = escape(kid(c, "note-citation")?.textContent ?? String(notes.length + 1));
          notes.push(`<div style="font-size:9pt"><sup>${mark}</sup> </div>${blocks(kids(kid(c, "note-body")), set)}`.replace(/<\/div><div style="([^"]*)">/, (_, s: string) => `<span style="${s}">`).replace(/<\/div>/, "</span></div>"));
          out += `<sup>${mark}</sup>`;
          break;
        }
        case "frame": out += frame(c, set); break;
        case "ruby": out += inline(kid(c, "ruby-base") ?? c, set); break;
        default: out += inline(c, set);
      }
    }
    return out;
  }

  function frame(f: Element, set: Map<string, Element>): string {
    const image = kids(f, "image").find(i => attr(i, "href") && !/svm|emf|wmf$/i.test(attr(i, "href")!)) ?? kid(f, "image");
    if (image) {
      const w = pt(attr(f, "width")), h = pt(attr(f, "height"));
      return `<img src="${escape((attr(image, "href") ?? "").replace(/^\.\//, ""))}" alt="${escape(kid(f, "title")?.textContent ?? kid(f, "desc")?.textContent ?? "")}" style="${w ? `width:${w}pt;` : ""}${h ? `height:${h}pt` : ""}">`;
    }
    const box = kid(f, "text-box");
    if (box) return blocks(kids(box), set);
    if (kid(f, "object")) warnings.add("Embedded objects without a stored picture, such as some charts and equations, are left out.");
    return "";
  }

  function list(e: Element, set: Map<string, Element>, level: number, inherited?: string): string {
    const name = attr(e, "style-name") ?? inherited, style = kids(name ? lists.get(name) : undefined).find(l => attr(l, "level") === String(level));
    const number = style?.localName === "list-level-style-number", format = attr(style, "num-format");
    const type = number ? { "1": "decimal", a: "lower-alpha", A: "upper-alpha", i: "lower-roman", I: "upper-roman" }[format ?? ""] ?? "none" : style ? "disc" : "none";
    const tag = number ? "ol" : "ul";
    const start = attr(style, "start-value");
    return `<${tag} style="margin:0;padding-left:20pt;list-style-type:${type}"${number && start ? ` start="${Number(start) || 1}"` : ""}>${kids(e).map(i => i.localName === "list-header" ? `<li style="list-style-type:none">${blocks(kids(i), set, level + 1, name)}</li>` : `<li${attr(i, "start-value") ? ` value="${Number(attr(i, "start-value")) || 1}"` : ""}>${blocks(kids(i), set, level + 1, name, true)}</li>`).join("")}</${tag}>`;
  }

  function tableHtml(t: Element, set: Map<string, Element>): string {
    const widths: number[] = [];
    const cols = (e: Element): void => { for (const c of kids(e)) if (c.localName === "table-column") for (let i = 0; i < Math.min(200, Number(attr(c, "number-columns-repeated") ?? 1) || 1); i++) widths.push(styleOf(set, "table-column", attr(c, "style-name")).column ?? 0); else if (/^table-(columns|header-columns|column-group)$/.test(c.localName)) cols(c); };
    cols(t);
    const rows = (e: Element): string => kids(e).map(r => {
      if (r.localName === "table-header-rows") return `<thead>${rows(r)}</thead>`;
      if (/^table-(rows|row-group)$/.test(r.localName)) return rows(r);
      if (r.localName !== "table-row") return "";
      const cells = kids(r).map(c => c.localName !== "table-cell" ? "" : `<td colspan="${Number(attr(c, "number-columns-spanned") ?? 1) || 1}" rowspan="${Number(attr(c, "number-rows-spanned") ?? 1) || 1}" style="${css(styleOf(set, "table-cell", attr(c, "style-name")).css)}">${blocks(kids(c), set)}</td>`.repeat(Math.min(200, Number(attr(c, "number-columns-repeated") ?? 1) || 1))).join("");
      return `<tr>${cells}</tr>`;
    }).join("");
    return `<table data-widths="${widths.join()}">${rows(t)}</table>`;
  }

  let master: string | undefined;
  function blocks(list_: Element[], set: Map<string, Element>, level = 1, listStyle?: string, inList = false): string {
    return list_.map(e => {
      switch (e.localName) {
        case "p": case "h": {
          const s = styleOf(set, "paragraph", attr(e, "style-name"));
          if (s.page && master === undefined && set === table) master = s.page;
          // The list gives its paragraphs their indent.
          const body = inline(e, set), style = css(s.css + (inList ? "margin-left:0;text-indent:0;" : ""));
          return `<div style="margin:0;${style}"${e.localName === "h" ? ` data-level="${Number(attr(e, "outline-level") ?? 1) || 1}"` : ""}${s.tabs ? ` data-tabs="${escape(s.tabs)}"` : ""}>${body || "\u00A0"}</div>`;
        }
        case "list": return list(e, set, level, listStyle);
        case "table": return tableHtml(e, set);
        case "section": case "index-body": case "index-title": return blocks(kids(e), set, level);
        case "table-of-content": case "illustration-index": case "table-index": case "object-index": case "user-index": case "alphabetical-index": case "bibliography": return blocks(kids(kid(e, "index-body")), set, level);
        case "frame": return `<div>${frame(e, set)}</div>`;
        default: return "";
      }
    }).join("");
  }

  const html = blocks(kids(text), table);
  let page: PageSetup = pageOf("a4", false, 56.7), header = "", footer = "";
  if (styles) {
    const masters = all(styles, "master-page"), mp = masters.find(m => attr(m, "name") === master) ?? masters.find(m => attr(m, "name") === "Standard") ?? masters[0];
    const layout = all(styles, "page-layout").find(l => attr(l, "name") === attr(mp, "page-layout-name")), p = kid(layout, "page-layout-properties");
    const m = (side: string) => pt(attr(p, `margin-${side}`) ?? attr(p, "margin")) ?? 56.7;
    const w = pt(attr(p, "page-width")), h = pt(attr(p, "page-height"));
    if (w && h && w > 72 && h > 72) page = { w, h, top: m("top"), right: m("right"), bottom: m("bottom"), left: m("left"), header: m("top"), footer: m("bottom") };
    header = blocks(kids(kid(mp, "header")), head); footer = blocks(kids(kid(mp, "footer")), head);
    if (masters.length > 1 && /first/i.test(masters.map(x => attr(x, "name")).join())) warnings.add("Only the main page layout is used; different first or special pages follow it.");
  }
  const o = { avail: Math.max(72, page.w - page.left - page.right), size: 12, font: "Times New Roman", outline: true, warnings, anchor: (id: string) => id, picture: (src: string) => parts[src] ? src : undefined, link: (href: string) => href.startsWith("#") ? href : webLink(href) };
  const make = (h: string): Block[] | undefined => h ? readHtml(dom.parse(`<body>${h}</body>`, "text/html").body, o) : undefined;
  const body = make(html);
  if (!body?.length) throw new DocxError("This document is empty.");
  const top = make(header), bottom = make(footer), after = notes.length ? make(notes.join("")) : undefined;
  const meta = parts["meta.xml"] ? parseXml(parts["meta.xml"], dom, bad) : undefined;
  return { parts, model: { ...docOf([{ page, newPage: true, blocks: body, ...(top ? { header: top } : {}), ...(bottom ? { footer: bottom } : {}) }], { title: (meta && all(meta, "title")[0]?.textContent?.trim()) ?? "", warnings: [...warnings], addSpacing: true }), notes: after ?? [] } };
}
