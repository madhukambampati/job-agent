// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { DocxError, formatNumber, picturesIn, readDocx, type Para, type Table } from "../src/engine/docx";
import { typeset, type DrawEnv } from "../src/engine/docx-pdf";

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const enc = (s: string) => new TextEncoder().encode(s);
const parse = (xml: string) => new DOMParser().parseFromString(xml, "application/xml") as Document;
function docx(body: string, more: Record<string, string> = {}, rels = "") {
  const parts: Record<string, Uint8Array> = {
    "_rels/.rels": enc(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="${REL}/officeDocument" Target="word/document.xml"/></Relationships>`),
    "word/document.xml": enc(`<w:document ${NS}><w:body>${body}</w:body></w:document>`),
    "word/_rels/document.xml.rels": enc(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>`),
  };
  for (const [k, v] of Object.entries(more)) parts[k] = enc(v);
  return parts;
}
const p = (text: string, ppr = "", rpr = "") => `<w:p>${ppr ? `<w:pPr>${ppr}</w:pPr>` : ""}<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ""}<w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
const read = (parts: Record<string, Uint8Array>) => readDocx(parts, parse);
const words = (b: Para) => b.items.map(i => i.t === "text" ? i.text : "").join("");
const env: DrawEnv = { measure: (t, s) => t.length * s.size * 0.5, draw: async () => { throw new Error("nothing should be drawn as a picture"); } };
const opts = { family: "auto", pageSize: "document", pictures: new Map() } as const;

describe("Word documents", () => {
  it("applies document defaults, style chains and direct formatting in order", () => {
    const styles = `<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults>
      <w:style w:type="paragraph" w:default="1" w:styleId="N"/><w:style w:type="paragraph" w:styleId="A"><w:basedOn w:val="N"/><w:rPr><w:b/><w:color w:val="FF0000"/></w:rPr></w:style>
      <w:style w:type="paragraph" w:styleId="B"><w:basedOn w:val="A"/><w:pPr><w:jc w:val="center"/></w:pPr><w:rPr><w:sz w:val="40"/></w:rPr></w:style></w:styles>`;
    const m = read(docx(p("Hi", '<w:pStyle w:val="B"/>', '<w:b w:val="0"/>') + p("Plain"), { "word/styles.xml": styles }, `<Relationship Id="s" Type="${REL}/styles" Target="styles.xml"/>`));
    const [a, b] = m.sections[0]!.blocks as Para[];
    expect(a!.props.align).toBe("center");
    expect(a!.items[0]).toMatchObject({ t: "text", text: "Hi", props: { size: 20, bold: false, color: "FF0000" } });
    expect(b!.items[0]).toMatchObject({ props: { size: 11, bold: false } });
  });

  it("numbers lists, restarts lower levels and formats numbers", () => {
    const lvl = (i: number, fmt: string, text: string) => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${text}"/></w:lvl>`;
    const numbering = `<w:numbering ${NS}><w:abstractNum w:abstractNumId="0">${lvl(0, "decimal", "%1.")}${lvl(1, "lowerLetter", "%1.%2)")}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;
    const li = (t: string, l: number) => p(t, `<w:numPr><w:ilvl w:val="${l}"/><w:numId w:val="1"/></w:numPr>`);
    const m = read(docx([li("a", 0), li("b", 1), li("c", 1), li("d", 0), li("e", 1)].join(""), { "word/numbering.xml": numbering }, `<Relationship Id="n" Type="${REL}/numbering" Target="numbering.xml"/>`));
    expect((m.sections[0]!.blocks as Para[]).map(x => x.label?.text)).toEqual(["1.", "1.a)", "1.b)", "2.", "2.a)"]);
    expect(formatNumber(1994, "upperRoman")).toBe("MCMXCIV");
    expect(formatNumber(28, "lowerLetter")).toBe("bb");
  });

  it("reads merged cells and the coloured parts of a table style", () => {
    const styles = `<w:styles ${NS}><w:style w:type="table" w:styleId="T"><w:tblStylePr w:type="firstRow"><w:rPr><w:b/></w:rPr><w:tcPr><w:shd w:fill="111111"/></w:tcPr></w:tblStylePr><w:tblStylePr w:type="band1Horz"><w:tcPr><w:shd w:fill="EEEEEE"/></w:tcPr></w:tblStylePr><w:tblStylePr w:type="firstCol"><w:rPr><w:b/></w:rPr></w:tblStylePr></w:style></w:styles>`;
    const tc = (t: string, pr = "") => `<w:tc><w:tcPr>${pr}</w:tcPr>${p(t)}</w:tc>`;
    const table = `<w:tbl><w:tblPr><w:tblStyle w:val="T"/><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="1" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid><w:gridCol w:w="2000"/><w:gridCol w:w="2000"/></w:tblGrid>
      <w:tr>${tc("Head", '<w:gridSpan w:val="2"/>')}</w:tr><w:tr>${tc("a", '<w:vMerge w:val="restart"/>')}${tc("b")}</w:tr><w:tr>${tc("", "<w:vMerge/>")}${tc("c")}</w:tr></w:tbl>`;
    const t = read(docx(table, { "word/styles.xml": styles }, `<Relationship Id="s" Type="${REL}/styles" Target="styles.xml"/>`)).sections[0]!.blocks[0] as Table;
    expect(t.rows[0]!.cells[0]).toMatchObject({ span: 2, shade: "111111" });
    expect(t.rows[1]!.cells[0]).toMatchObject({ rows: 2, shade: "EEEEEE" });
    expect(t.rows[2]!.cells[1]!.shade).toBeUndefined();
    expect((t.rows[1]!.cells[0]!.blocks[0] as Para).items[0]).toMatchObject({ props: { bold: true } });
    expect((t.rows[1]!.cells[1]!.blocks[0] as Para).items[0]).toMatchObject({ props: { bold: false } });
  });

  it("leaves out deleted and hidden text and keeps inserted text", () => {
    const body = `<w:p><w:r><w:t xml:space="preserve">Keep </w:t></w:r><w:del><w:r><w:delText>gone</w:delText></w:r></w:del><w:ins><w:r><w:t>added</w:t></w:r></w:ins><w:r><w:rPr><w:vanish/></w:rPr><w:t>hidden</w:t></w:r></w:p>`;
    expect(words(read(docx(body)).sections[0]!.blocks[0] as Para)).toBe("Keep added");
  });

  it("only links to web, mail and phone addresses", async () => {
    const link = (id: string, t: string) => `<w:p><w:hyperlink r:id="${id}"><w:r><w:t>${t}</w:t></w:r></w:hyperlink></w:p>`;
    const rel = (id: string, to: string) => `<Relationship Id="${id}" Type="${REL}/hyperlink" TargetMode="External" Target="${to}"/>`;
    const m = read(docx(link("a", "site") + link("b", "script") + link("c", "file"), {}, rel("a", "https://example.com/") + rel("b", "javascript:alert(1)") + rel("c", "file:///etc/passwd")));
    expect((m.sections[0]!.blocks as Para[]).map(b => (b.items[0] as { href?: string }).href)).toEqual(["https://example.com/", undefined, undefined]);
  });

  it("refuses files that aren't Word documents and XML with a DTD", () => {
    expect(() => read({ "a.txt": enc("x") })).toThrow(DocxError);
    const bad = docx("");
    bad["word/document.xml"] = enc(`<!DOCTYPE x [<!ENTITY a "b">]><w:document ${NS}><w:body/></w:document>`);
    expect(() => read(bad)).toThrow(DocxError);
  });

  it("typesets pages of the right size with page breaks and page numbers", async () => {
    const footer = `<w:ftr ${NS}><w:p><w:r><w:t xml:space="preserve">Page </w:t></w:r><w:fldSimple w:instr=" PAGE "><w:r><w:t>1</w:t></w:r></w:fldSimple></w:p></w:ftr>`;
    const sect = '<w:sectPr><w:footerReference w:type="default" r:id="f"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:bottom="1440" w:left="1440" w:right="1440" w:footer="700" w:header="700"/></w:sectPr>';
    const m = read(docx(p("One") + '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' + p("Two ".repeat(2000)) + sect, { "word/footer1.xml": footer }, `<Relationship Id="f" Type="${REL}/footer" Target="footer1.xml"/>`));
    const { doc, pages, drawn } = await typeset(m, opts, env);
    expect(pages).toBe(3);
    expect(drawn).toBe(false);
    expect(doc.getPageCount()).toBe(3);
    expect(doc.getPage(0).getWidth()).toBeCloseTo(595.3, 0);
    expect((await typeset(m, { ...opts, pageSize: "letter" }, env)).doc.getPage(0).getWidth()).toBeCloseTo(612, 0);
    expect(picturesIn(m)).toEqual([]);
  });

  it("uses the larger of the spaces between two paragraphs, unless the file asks for both", async () => {
    // 60 paragraphs with 20 pt before and after: about 34 pt each, or 54 pt when the spaces add up.
    const body = p("x", '<w:spacing w:before="400" w:after="400"/>').repeat(60);
    const settings = `<w:settings ${NS}><w:compat><w:doNotUseHTMLParagraphAutoSpacing/></w:compat></w:settings>`;
    const count = async (parts: Record<string, Uint8Array>) => (await typeset(read(parts), opts, env)).pages;
    const larger = await count(docx(body)), both = await count(docx(body, { "word/settings.xml": settings }, `<Relationship Id="s" Type="${REL}/settings" Target="settings.xml"/>`));
    expect(larger).toBeLessThan(both);
  });
});
