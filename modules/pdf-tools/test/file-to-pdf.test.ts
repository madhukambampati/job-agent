// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { PDFDict, PDFDocument, PDFHexString, PDFName } from "@cantoo/pdf-lib";
import { cssColor, cssLength, parseDecls, parseSheet } from "../src/engine/css";
import { DocxError, type Block, type Para, type Parts, type Table } from "../src/engine/docx";
import { typeset, type DrawEnv } from "../src/engine/docx-pdf";
import { readEpub, type DomEnv } from "../src/engine/epub";
import { pageOf, readHtml, webLink } from "../src/engine/html-doc";
import { readOdt } from "../src/engine/odt";
import { comicPages, readMarkdown, readSheets, readText, readWebPage } from "../src/engine/reflow";
import { readRtf } from "../src/engine/rtf";
import { savePdf } from "../src/engine/pdf";

const enc = (s: string) => new TextEncoder().encode(s);
const dom: DomEnv = { parse: (t, type) => new DOMParser().parseFromString(t, type) };
const flow = { page: pageOf("a5"), size: 12, pageNumbers: false };
const words = (b: Block | undefined): string => !b ? "" : b.t === "para" ? b.items.map(i => i.t === "text" ? i.text : i.t === "br" ? "\n" : "").join("") : b.rows.map(r => r.cells.map(c => c.blocks.map(words).join("/")).join("|")).join("\n");
const html = (body: string, sheets: string[] = []) => readHtml(dom.parse(`<body>${body}</body>`, "text/html").body, { avail: 400, size: 12, font: "serif", sheets, link: h => h.startsWith("#") ? h : webLink(h), anchor: id => id, outline: true });
const run = (b: Block | undefined, n = 0) => { const i = (b as Para).items.filter(x => x.t === "text")[n]; return i?.t === "text" ? i.props : undefined; };
const env: DrawEnv = { measure: (t, s) => t.length * s.size * 0.5, draw: async t => ({ mask: { data: new Uint8Array(t.length * 4).fill(255), width: t.length * 2, height: 2 }, w: t.length * 6, h: 12, ascent: 10 }) };

describe("CSS", () => {
  it("reads declarations, shorthands and !important", () => {
    const d = parseDecls('margin: 1em 2em; background:url("data:image/png;base64,AA;B") #ff0; color:red !important; font: italic bold 14px/1.5 "My Font", serif');
    expect(d.normal).toMatchObject({ "margin-top": "1em", "margin-left": "2em", "margin-bottom": "1em", "background-color": "#ff0", "font-size": "14px", "font-weight": "bold", "line-height": "1.5" });
    expect(d.important).toEqual({ color: "red" });
  });
  it("opens print rules and skips screen conditions", () => {
    expect(parseSheet('@import "x.css"; /* { */ p{a:b} @media print{q{c:d}} @media (max-width:9px){r{e:f}} @font-face{src:url(x)} s::after{content:"}"} t{g:h}').map(r => r.selector)).toEqual(["p", "q", "s::after", "t"]);
  });
  it("reads colours and lengths", () => {
    expect([cssColor("#abc"), cssColor("rgb(255, 0, 16)"), cssColor("rgba(0,0,0,0)"), cssColor("navy"), cssColor("inherit")]).toEqual(["AABBCC", "FF0010", undefined, "000080", undefined]);
    expect([cssLength("2em", 10, 0, 12), cssLength("50%", 10, 200, 12), cssLength("16px", 10, 0, 12), cssLength("0", 10, 0, 12), cssLength("auto", 10, 0, 12)]).toEqual([20, 100, 12, 0, undefined]);
  });
});

describe("HTML", () => {
  it("collapses spaces across elements and hides what the page hides", () => {
    const b = html("<p>One <b> two</b>\n three </p><p style='display:none'>no</p><script>x</script><p hidden>no</p>  <p>four<br></p>");
    expect(b.map(words)).toEqual(["One two three", "four"]);
    expect(run(b[0], 1)?.bold).toBe(true);
  });
  it("lets the more specific rule win, and inline style over both", () => {
    const b = html('<p class="a" id="i">x</p><p class="a" style="color:blue">y</p>', ["#i{color:red} .a{color:green;text-align:center} p{color:black}"]);
    expect([run(b[0])?.color, run(b[1])?.color]).toEqual(["FF0000", "0000FF"]);
    expect((b[0] as Para).props.align).toBe("center");
  });
  it("joins touching margins instead of adding them", () => {
    const b = html("<div style='margin-bottom:30pt'><p style='margin:10pt 0'>a</p></div><p style='margin:20pt 0'>b</p>");
    expect((b[1] as Para).props.before).toBe(30);
  });
  it("numbers lists, with starts, values and nested levels", () => {
    const b = html('<ol start="3"><li>a</li><li value="7"><p>b</p><ul><li>c</li></ul></li><li>d</li></ol><ol type="a"><li>e</li></ol>') as Para[];
    expect(b.map(x => [x.label?.text, words(x)])).toEqual([["3.", "a"], ["7.", "b"], ["–", "c"], ["8.", "d"], ["a.", "e"]]);
  });
  it("keeps the indent of code", () => {
    expect(words(html("<pre>if x:\n    y</pre>")[0])).toBe("if x:\n\u00A0\u00A0\u00A0\u00A0y");
  });
  it("reads tables with spans, headings and widths that fit", () => {
    const t = html(`<table><thead><tr><th colspan="2">H</th><th>K</th></tr></thead><tr><td rowspan="2">a</td><td>b</td><td>${"long words ".repeat(40)}</td></tr><tr><td>c</td><td>d</td></tr></table>`).find(b => b.t === "table") as Table;
    expect(t.rows.map(r => r.cells.map(c => [c.col, c.span, c.rows]))).toEqual([[[0, 2, 1], [2, 1, 1]], [[0, 1, 2], [1, 1, 1], [2, 1, 1]], [[1, 1, 1], [2, 1, 1]]]);
    expect(t.rows[0]!.header).toBe(true);
    expect(t.widths.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(400.01);
  });
  it("drops unsafe links, keeps web and inner ones", () => {
    const i = (html('<p><a href="javascript:x">a</a><a href="https://e.org">b</a><a href="#z">c</a></p><p id="z">d</p>')[0] as Para).items;
    expect(i.map(x => x.t === "text" ? x.href : 0)).toEqual([undefined, "https://e.org", "#z"]);
  });
  it("counts pictures it won't fetch", () => {
    expect(readWebPage('<p>Hi</p><img src="https://e.org/a.png" alt="A cat">', dom, flow).model.warnings[0]).toMatch(/^1 picture is linked/);
  });
});

const container = '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/b.opf"/></rootfiles></container>';
const book = (more: Record<string, string> = {}): Parts => Object.fromEntries(Object.entries({
  "META-INF/container.xml": container,
  "OEBPS/b.opf": `<package xmlns="http://www.idpf.org/2007/opf" xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>My Book</dc:title><dc:creator>A. Writer</dc:creator></metadata><manifest>
    <item id="a" href="text/one%20a.xhtml" media-type="application/xhtml+xml"/><item id="b" href="text/two.xhtml" media-type="application/xhtml+xml"/><item id="n" href="nav.xhtml" properties="nav" media-type="application/xhtml+xml"/><item id="x" href="text/extra.xhtml" media-type="application/xhtml+xml"/></manifest>
    <spine><itemref idref="a"/><itemref idref="x" linear="no"/><itemref idref="b"/></spine></package>`,
  "OEBPS/nav.xhtml": '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol><li><a href="text/one%20a.xhtml">One</a><ol><li><a href="text/one%20a.xhtml#s">Inside</a></li></ol></li><li><a href="text/two.xhtml">Two</a></li></ol></nav></body></html>',
  "OEBPS/s.css": '@import "t.css"; h1{color:#0000ff}',
  "OEBPS/t.css": "p{text-align:justify}",
  "OEBPS/text/one a.xhtml": '<?xml version="1.0"?><!DOCTYPE html [<!ENTITY z "zz">]><html xmlns="http://www.w3.org/1999/xhtml"><head><link rel="stylesheet" href="../s.css"/><title/></head><body><h1>One</h1><p>caf&eacute;&nbsp;&amp; <a href="two.xhtml#end">go</a></p><p id="s">Part</p></body></html>',
  "OEBPS/text/two.xhtml": "<html><body><p>Broken <br> markup<p id=end>The end</body></html>",
  "OEBPS/text/extra.xhtml": "<html><body><p>Extra</p></body></html>",
  ...more,
}).map(([k, v]) => [k, enc(v)]));

describe("EPUB", () => {
  it("reads chapters in order with styles, entities, links and contents", async () => {
    const { model } = await readEpub(book(), dom, flow);
    expect([model.title, model.author]).toEqual(["My Book", "A. Writer"]);
    expect(model.sections.map(s => s.blocks.map(words))).toEqual([["One", "café\u00A0& go", "Part"], ["Broken \nmarkup", "The end"]]);
    expect(run(model.sections[0]!.blocks[0])?.color).toBe("0000FF");
    expect((model.sections[0]!.blocks[1] as Para).props.align).toBe("justify");
    expect(model.outline?.map(o => [o.title, o.level])).toEqual([["One", 1], ["Inside", 2], ["Two", 1]]);
  });
  it("writes bookmarks and inner links that lead to the right page", async () => {
    const { model } = await readEpub(book(), dom, flow);
    const { doc, pages } = await typeset(model, { family: "auto", pageSize: "document", pictures: new Map() }, env);
    expect(pages).toBe(2);
    const pdf = await PDFDocument.load(await savePdf(doc)), all = pdf.getPages();
    const top = pdf.catalog.lookup(PDFName.of("Outlines"), PDFDict), first = top.lookup(PDFName.of("First"), PDFDict), last = top.lookup(PDFName.of("Last"), PDFDict);
    expect([first, first.lookup(PDFName.of("First"), PDFDict), last].map(d => d.lookup(PDFName.of("Title"), PDFHexString).decodeText())).toEqual(["One", "Inside", "Two"]);
    expect(String(last.get(PDFName.of("Dest")))).toContain(String(all[1]!.ref));
    const link = all[0]!.node.Annots()!.lookup(0, PDFDict);
    expect(String(link.get(PDFName.of("Dest")))).toContain(String(all[1]!.ref));
  });
  const locked = (algorithm: string) => ({ "META-INF/encryption.xml": `<encryption xmlns:e="http://www.w3.org/2001/04/xmlenc#"><e:EncryptedData><e:EncryptionMethod Algorithm="${algorithm}"/></e:EncryptedData></encryption>` });
  it("refuses copy-protected books, but not scrambled fonts", async () => {
    await expect(readEpub(book(locked("http://www.w3.org/2001/04/xmlenc#aes128-cbc")), dom, flow)).rejects.toThrow(/copy-protected/);
    await expect(readEpub(book({ "META-INF/license.lcpl": "{}" }), dom, flow)).rejects.toThrow(/copy-protected/);
    await expect(readEpub(book(locked("http://www.idpf.org/2008/embedding")), dom, flow)).resolves.toBeTruthy();
  });
  it("explains damaged files", async () => {
    await expect(readEpub({}, dom, flow)).rejects.toThrow(DocxError);
    await expect(readEpub(book({ "OEBPS/b.opf": "<package" }), dom, flow)).rejects.toThrow(/damaged/);
  });
});

describe("RTF", () => {
  const read = (s: string) => readRtf(enc(s), dom).model;
  it("reads formatting, code pages, Unicode and special characters", () => {
    const m = read("{\\rtf1\\ansi\\ansicpg1252{\\fonttbl{\\f0 Arial;}{\\f1\\fcharset204 Times;}}{\\colortbl;\\red255\\green0\\blue0;}{\\*\\generator X;}\\f0\\fs28 Caf\\'e9 {\\b bold}\\cf1  red\\par\\pard\\qc\\f1 \\'cf\\'f0 \\u3108?\\u3142?\\emdash\\par}");
    const [a, b] = m.sections[0]!.blocks as Para[];
    expect(words(a)).toBe("Café bold red");
    expect([run(a)?.size, run(a)?.font, run(a, 1)?.bold]).toEqual([14, "Arial", true]);
    expect(words(b)).toBe("Пр తె—".replace("తె", String.fromCharCode(3108, 3142)));
    expect(b!.props.align).toBe("center");
  });
  it("reads tables, links, footers and leaves deleted text out", () => {
    const m = read('{\\rtf1{\\footer Page {\\field{\\*\\fldinst PAGE}{\\fldrslt 1}}\\par}\\trowd\\cellx2000\\cellx6000\\pard\\intbl A\\cell B\\cell\\row\\pard {\\field{\\*\\fldinst HYPERLINK "https://e.org"}{\\fldrslt site}}{\\deleted gone}\\par}');
    const t = m.sections[0]!.blocks.find(b => b.t === "table") as Table;
    expect(words(t)).toBe("A|B");
    expect(t.widths).toEqual([100, 200]);
    const last = m.sections[0]!.blocks.at(-1) as Para;
    expect([words(last), last.items[0]?.t === "text" && last.items[0].href]).toEqual(["site", "https://e.org"]);
    expect((m.sections[0]!.footer![0] as Para).items.map(i => i.t)).toEqual(["text", "field"]);
  });
  it("keeps tab stops with their alignment and dots", () => {
    expect((read("{\\rtf1\\pard\\li200\\tqr\\tldot\\tx8000 One\\tab 5\\par}").sections[0]!.blocks[0] as Para).props.tabs).toEqual([{ at: 400, align: "right", dots: true }]);
  });
  it("refuses other files", () => expect(() => read("hello")).toThrow(/Rich Text/));
});

describe("ODT", () => {
  const ns = ["office", "style", "text", "table", "fo", "xlink", "draw", "svg"].map(n => `xmlns:${n}="urn:${n}"`).join(" ");
  const odt = (body: string, auto = "") => ({ "content.xml": enc(`<office:document-content ${ns}><office:automatic-styles>${auto}</office:automatic-styles><office:body><office:text>${body}</office:text></office:body></office:document-content>`) });
  it("reads headings, spaces, styles with parents, lists and tables", () => {
    const m = readOdt(odt(
      '<text:tracked-changes><text:p>old</text:p></text:tracked-changes><text:h text:outline-level="2">Head</text:h><text:p text:style-name="B">a<text:s text:c="2"/>b<text:tab/>c</text:p><text:list text:style-name="L"><text:list-item><text:p>one</text:p></text:list-item><text:list-item><text:p>two</text:p></text:list-item></text:list><table:table><table:table-row><table:table-cell><text:p>x</text:p></table:table-cell><table:table-cell table:number-columns-repeated="2"><text:p>y</text:p></table:table-cell></table:table-row></table:table>',
      '<style:style style:name="A" style:family="paragraph"><style:text-properties fo:font-weight="bold" fo:font-size="20pt"/></style:style><style:style style:name="B" style:family="paragraph" style:parent-style-name="A"><style:paragraph-properties fo:text-align="end"/></style:style><text:list-style style:name="L"><text:list-level-style-number text:level="1" style:num-format="i"/></text:list-style>'), dom).model;
    const b = m.sections[0]!.blocks;
    expect((b[0] as Para).outline).toEqual({ title: "Head", level: 2 });
    expect(words(b[1])).toBe("a\u00A0\u00A0bc");
    expect([run(b[1])?.bold, run(b[1])?.size, (b[1] as Para).props.align]).toEqual([true, 20, "right"]);
    expect((b.slice(2, 4) as Para[]).map(x => [x.label?.text, words(x)])).toEqual([["i.", "one"], ["ii.", "two"]]);
    expect(words(b.find(x => x.t === "table"))).toBe("x|y|y");
  });
  it("explains passwords and other OpenDocument kinds", () => {
    expect(() => readOdt({ "META-INF/manifest.xml": enc("<manifest:encryption-data/>") }, dom)).toThrow(/password/);
    expect(() => readOdt({ "content.xml": enc(`<office:document-content ${ns}><office:body><office:spreadsheet/></office:body></office:document-content>`) }, dom)).toThrow(/isn't a text document/);
  });
});

describe("text, Markdown, tables and comics", () => {
  it("keeps plain text line by line in any script", () => {
    expect(readText(enc("తెలుగు\r\n\r\n  b\tc\n"), flow).model.sections[0]!.blocks.map(words)).toEqual(["తెలుగు", "", "\u00A0\u00A0b\u00A0\u00A0\u00A0 c"]);
    expect(() => readText(enc(" \n"), flow)).toThrow(/empty/);
  });
  it("reads Markdown without its front matter, and doesn't run HTML in it", async () => {
    const { model } = await readMarkdown(enc("---\ntitle: x\n---\n# Hi\n\n- [x] done\n- [ ] not\n\n| a | b |\n|---|--:|\n| 1 | 2 |\n\n<script>alert(1)</script>"), dom, flow);
    const b = model.sections[0]!.blocks;
    expect(b.filter(x => words(x)).map(words)).toEqual(["Hi", "[x] done", "[ ] not", "a|b\n1|2"]);
    expect((b[0] as Para).outline?.level).toBe(1);
  });
  it("turns wide sheets sideways, then splits their columns", () => {
    const row = (n: number, w = 8) => Array.from({ length: n }, () => "x".repeat(w));
    const make = (n: number) => readSheets([{ name: "S", rows: [row(n), row(n)] }], { ...flow, page: pageOf("a4", false, 36), header: true }).model;
    expect(make(4).sections[0]!.page.w).toBeLessThan(600);
    expect(make(14).sections[0]!.page.w).toBeGreaterThan(800);
    const split = make(60);
    expect(split.warnings[0]).toMatch(/too wide/);
    const tables = split.sections[0]!.blocks.filter(b => b.t === "table") as Table[];
    expect(tables.reduce((n, t) => n + t.widths.length, 0)).toBe(60);
    expect(tables.every(t => t.rows[0]!.header)).toBe(true);
    const wide = readSheets([{ name: "S", rows: [["RESPONSIBILITY", "Qty"], ["MMMMWWWW", 1]] }], { ...flow, page: pageOf("a4", false, 36), header: true }).model.sections[0]!.blocks[0] as Table;
    expect(wide.widths[0]!).toBeGreaterThan(14 * 10 * 0.62);
    expect(() => readSheets([{ name: "S", rows: [] }], { ...flow, header: true })).toThrow(/no filled cells/);
  });
  it("orders comic pages as a reader would", () => {
    const f = new Uint8Array();
    expect(comicPages({ "c/p10.jpg": f, "c/p2.jpg": f, "__MACOSX/c/._p1.jpg": f, "c/p1.PNG": f, "info.xml": f })).toEqual(["c/p1.PNG", "c/p2.jpg", "c/p10.jpg"]);
  });
});

describe("files with nothing to show", () => {
  const noise = Uint8Array.from({ length: 4000 }, (_, i) => (i * 73 + (i >> 3) * 31) % 256);
  it("refuses damaged or empty text files instead of making an empty PDF", async () => {
    await expect(readMarkdown(noise, dom, flow)).rejects.toThrow(/isn't a plain text file/);
    expect(() => readText(noise, flow)).toThrow(/isn't a plain text file/);
    expect(() => readWebPage("<div><p> &nbsp; </p></div>", dom, flow)).toThrow(/no text to convert/);
  });
  it("keeps other alphabets and old encodings", async () => {
    expect((await readMarkdown(enc("తెలుగు हिन्दी العربية"), dom, flow)).model.sections[0]!.blocks.length).toBe(1);
    expect(readText(Uint8Array.from([0x93, 0x63, 0x61, 0x66, 0xe9, 0x94]), flow).model.sections[0]!.blocks.length).toBe(1);
  });
});
