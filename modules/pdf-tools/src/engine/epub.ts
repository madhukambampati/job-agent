/** Reads an EPUB (2 or 3) into the document model. Copy-protected books are refused, never unlocked. */
import { DocxError, type DocxModel, type PageSetup, type Parts, type Section } from "./docx";
import { docOf, numberFooter, readHtml, webLink } from "./html-doc";

/** DOM parsing supplied by the browser, or jsdom in tests. */
export interface DomEnv { parse(text: string, type: "application/xml" | "text/html" | "application/xhtml+xml"): Document }
export interface ReflowOptions { page: PageSetup; size: number; pageNumbers: boolean; /** A small line at the foot of every page. */ footer?: string }
export interface Read { model: DocxModel; parts: Parts }

const all = (e: ParentNode & { getElementsByTagNameNS?: Document["getElementsByTagNameNS"] }, name: string) => [...(e as Document).getElementsByTagNameNS("*", name)];
const FONT_ONLY = /^(http:\/\/www\.idpf\.org\/2008\/embedding|http:\/\/ns\.adobe\.com\/pdf\/enc#RC)$/;
const PROTECTED = "This book is copy-protected (DRM), so it can't be converted. Use a copy without protection: many shops and authors offer one.";

export function decodeText(b: Uint8Array, declared?: string): string {
  const bom = b[0] === 0xff && b[1] === 0xfe ? "utf-16le" : b[0] === 0xfe && b[1] === 0xff ? "utf-16be" : b[0] === 0xef && b[1] === 0xbb ? "utf-8" : undefined;
  if (!bom && !declared) { try { return new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { return new TextDecoder("windows-1252").decode(b); } }
  try { return new TextDecoder(bom ?? declared).decode(b); } catch { return new TextDecoder().decode(b); }
}

/** XML without its DTD, so that entity tricks can't work, and with named characters written out. */
function clean(text: string, dom: DomEnv): string {
  const names = new Map<string, string>();
  return text.replace(/<!DOCTYPE[^>[]*(\[[\s\S]*?\]\s*)?>/i, "").replace(/&([a-z][a-z0-9]*);/gi, (whole, n: string) => {
    if (/^(amp|lt|gt|quot|apos)$/.test(n)) return whole;
    let c = names.get(n);
    if (c === undefined) { c = dom.parse(`<p>&${n};</p>`, "text/html").body.textContent ?? ""; names.set(n, c); }
    return c.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  });
}
export function parseXml(b: Uint8Array, dom: DomEnv, what: string): Document {
  const head = new TextDecoder("latin1").decode(b.subarray(0, 200));
  const doc = dom.parse(clean(decodeText(b, /encoding=["']([\w-]+)["']/i.exec(head)?.[1]), dom).trimStart(), "application/xml");
  if (!doc.documentElement || doc.getElementsByTagName("parsererror").length) throw new DocxError(what);
  return doc;
}
/** A chapter: XHTML if it is well formed, otherwise read as forgiving HTML. */
function parseChapter(b: Uint8Array, dom: DomEnv): Document {
  const head = new TextDecoder("latin1").decode(b.subarray(0, 200));
  const text = clean(decodeText(b, /encoding=["']([\w-]+)["']/i.exec(head)?.[1]), dom).trimStart();
  const doc = dom.parse(text, "application/xhtml+xml");
  if (doc.documentElement && !doc.getElementsByTagName("parsererror").length) return doc;
  return dom.parse(text.replace(/^<\?xml[^>]*\?>/, "").replace(/<(?!(?:br|hr|img|meta|link|input|col|area|base|source|wbr|embed|param|track)\b)([a-z][\w:-]*)(\s[^<>]*?)?\/>/gi, "<$1$2></$1>"), "text/html");
}

function resolver(parts: Parts) {
  const lower = new Map(Object.keys(parts).map(k => [k.toLowerCase(), k]));
  return (base: string, href: string): { path?: string; id: string } => {
    const [file = "", id = ""] = href.split("#");
    let id2 = id;
    try { id2 = decodeURIComponent(id); } catch { /* keep as written */ }
    if (!file) return { path: base, id: id2 };
    if (/^[a-z][a-z0-9+.-]*:/i.test(file)) return { id: id2 };
    let name = file.split("?")[0]!;
    try { name = decodeURIComponent(name); } catch { /* keep as written */ }
    const out = name.startsWith("/") ? [] : base.split("/").slice(0, -1);
    for (const p of name.split("/")) if (p === "..") out.pop(); else if (p && p !== ".") out.push(p);
    const path = lower.get(out.join("/").toLowerCase());
    return { ...(path ? { path } : {}), id: id2 };
  };
}

export async function readEpub(parts: Parts, dom: DomEnv, o: ReflowOptions, progress?: (done: number, of: number) => Promise<void> | void): Promise<Read> {
  const bad = "This EPUB is damaged and can't be read.";
  const enc = parts["META-INF/encryption.xml"];
  if (parts["META-INF/license.lcpl"]) throw new DocxError(PROTECTED);
  // Scrambled fonts are normal in unprotected books, and fonts aren't used here. Anything else encrypted is DRM.
  if (enc && all(parseXml(enc, dom, bad), "EncryptedData").some(d => !FONT_ONLY.test(all(d, "EncryptionMethod")[0]?.getAttribute("Algorithm") ?? ""))) throw new DocxError(PROTECTED);
  const container = parts["META-INF/container.xml"];
  if (!container) throw new DocxError("This isn't an EPUB book.");
  const find = resolver(parts);
  const opfPath = find("", all(parseXml(container, dom, bad), "rootfile")[0]?.getAttribute("full-path") ?? "").path;
  if (!opfPath) throw new DocxError(bad);
  const opf = parseXml(parts[opfPath]!, dom, bad);
  const warnings = new Set<string>();
  const meta = (n: string) => all(opf, n).map(e => e.textContent?.replace(/\s+/g, " ").trim()).filter(Boolean);
  const items = new Map(all(opf, "item").map(e => [e.getAttribute("id") ?? "", { path: find(opfPath, e.getAttribute("href") ?? "").path, type: e.getAttribute("media-type") ?? "", props: e.getAttribute("properties") ?? "" }]));
  if (all(opf, "meta").some(e => e.getAttribute("property") === "rendition:layout" && e.textContent?.trim() === "pre-paginated")) warnings.add("This book has a fixed page design. Its text and pictures are kept, but not their exact places on each page.");

  const spine = all(opf, "itemref").map(e => ({ item: items.get(e.getAttribute("idref") ?? ""), linear: e.getAttribute("linear") !== "no" })).filter(s => s.item?.path && s.linear).map(s => s.item!);
  if (!spine.length) throw new DocxError("This EPUB has no readable chapters.");

  const out: Parts = { ...parts }, avail = o.page.w - o.page.left - o.page.right;
  let drawings = 0;
  const rtl = all(opf, "spine")[0]?.getAttribute("page-progression-direction") === "rtl";
  const sections: Section[] = [], footer = o.pageNumbers ? numberFooter(o.size, "Times New Roman") : undefined;
  for (const [i, item] of spine.entries()) {
    const path = item.path!;
    await progress?.(i + 1, spine.length);
    if (/^image\//.test(item.type)) { sections.push({ page: o.page, newPage: true, blocks: readHtml(dom.parse(`<body><p align="center"><img src="x"></p></body>`, "text/html").body, { avail, size: o.size, font: "serif", picture: () => path, start: [path + "#"] }) }); continue; }
    const doc = parseChapter(parts[path]!, dom), sheets: string[] = [];
    const sheet = (from: string, depth = 0) => {
      const css = decodeText(parts[from]!);
      if (depth < 5) for (const m of css.matchAll(/@import\s+(?:url\()?\s*["']?([^"')\s;]+)/gi)) { const p = find(from, m[1]!).path; if (p && p !== from) sheet(p, depth + 1); }
      sheets.push(css);
    };
    for (const e of [...all(doc, "link"), ...all(doc, "style")]) {
      if (e.localName.toLowerCase() === "style") sheets.push(e.textContent ?? "");
      else if (/stylesheet/i.test(e.getAttribute("rel") ?? "") && !/alternate/i.test(e.getAttribute("rel") ?? "")) { const p = find(path, e.getAttribute("href") ?? "").path; if (p) sheet(p); }
    }
    const body = all(doc, "body")[0] ?? doc.documentElement;
    if (rtl && !body.hasAttribute("dir")) body.setAttribute("dir", "rtl");
    const blocks = readHtml(body, {
      avail, sheets, size: o.size, zoom: o.size / 12, font: "Times New Roman", warnings, start: [path + "#"],
      picture: src => {
        const data = /^data:image\/([\w+.-]+);base64,(.+)$/is.exec(src);
        if (data) return embedded(out, data[1]!, data[2]!);
        return find(path, src).path;
      },
      drawing: svg => { const name = `drawing-${++drawings}.svg`; out[name] = new TextEncoder().encode(svg); return name; },
      link: href => { const w = webLink(href); if (w) return w; const t = find(path, href); return t.path ? `#${t.path}#${t.id}` : undefined; },
      anchor: id => `${path}#${id}`,
    });
    if (blocks.length) sections.push({ page: o.page, newPage: true, blocks, ...(footer ? { footer } : {}) });
  }
  if (!sections.length) throw new DocxError("This EPUB has no text or pictures to convert.");

  // Bookmarks from the book's own contents: the EPUB 3 list, or the older NCX file.
  const outline: NonNullable<DocxModel["outline"]> = [];
  const add = (title: string | null | undefined, base: string, href: string | null, level: number) => {
    const t = href ? find(base, href) : undefined, name = title?.replace(/\s+/g, " ").trim();
    if (name && t?.path && outline.length < 5000) outline.push({ title: name.slice(0, 200), level, anchor: `${t.path}#${t.id}` });
  };
  const nav = [...items.values()].find(x => /\bnav\b/.test(x.props) && x.path), ncx = [...items.values()].find(x => x.type === "application/x-dtbncx+xml" && x.path);
  if (nav) {
    const navs = all(parseChapter(parts[nav.path!]!, dom), "nav"), toc = navs.find(n => [...n.attributes].some(a => a.localName.endsWith("type") && /\btoc\b/.test(a.value))) ?? navs[0];
    const list = (ol: Element | undefined, level: number): void => {
      for (const li of ol?.children ?? []) {
        const a = [...li.children].find(c => c.localName === "a");
        add(a?.textContent, nav.path!, a?.getAttribute("href") ?? null, level);
        if (level < 6) list([...li.children].find(c => c.localName === "ol"), a ? level + 1 : level);
      }
    };
    list(toc ? all(toc, "ol")[0] : undefined, 1);
  }
  if (!outline.length && ncx) {
    const walk = (e: Element | undefined, level: number): void => {
      for (const p of e?.children ?? []) if (p.localName === "navPoint") {
        add([...p.children].find(c => c.localName === "navLabel")?.textContent, ncx.path!, [...p.children].find(c => c.localName === "content")?.getAttribute("src") ?? null, level);
        if (level < 6) walk(p, level + 1);
      }
    };
    try { walk(all(parseXml(parts[ncx.path!]!, dom, bad), "navMap")[0], 1); } catch { /* a book without bookmarks is still a book */ }
  }
  return { parts: out, model: docOf(sections, { title: meta("title")[0] ?? "", author: meta("creator").join(", "), warnings: [...warnings], ...(outline.length ? { outline } : {}) }) };
}

/** Stores a base64 picture and returns its name. */
export function embedded(parts: Parts, type: string, base64: string): string | undefined {
  try {
    const raw = atob(base64.replace(/\s+/g, "")), ext = type.replace("svg+xml", "svg").replace("jpeg", "jpg");
    const name = `embedded-${Object.keys(parts).length}.${ext}`;
    parts[name] = Uint8Array.from(raw, c => c.charCodeAt(0));
    return name;
  } catch { return undefined; }
}
