// @vitest-environment jsdom
import { readFileSync, writeFileSync } from "node:fs";
import { unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { picturesIn, type Para, type Table } from "../src/engine/docx";
import { typeset, type DrawEnv } from "../src/engine/docx-pdf";
import { savePdf } from "../src/engine/pdf";
import { readPptx } from "../src/engine/pptx";
import { pathSteps, presetPath } from "../src/engine/shapes";

const parse = (xml: string) => new DOMParser().parseFromString(xml, "application/xml") as Document;
const parts = unzipSync(readFileSync("test/fixtures/slides.pptx"));
const words = (b: Para) => b.items.map(i => i.t === "text" ? i.text : "").join("");
const env: DrawEnv = { measure: (t, s) => t.length * s.size * 0.5, draw: async (t, s) => ({ mask: { data: new Uint8Array(4).fill(255), width: 2, height: 2 }, w: t.length * s.size * 0.5, h: s.size, ascent: s.size * 0.8 }) };

describe("PowerPoint files", () => {
  const m = readPptx(parts, parse), [cover, list, art, costs] = m.sections;
  it("reads slides, titles and order, and leaves out hidden slides", () => {
    expect(m.sections).toHaveLength(4);
    expect(m.sections.map(s => s.bookmark)).toEqual(["Village school plan", "What we need", undefined, "Costs"]);
    expect(cover!.page).toMatchObject({ w: 720, h: 540 });
    expect(m).toMatchObject({ title: "Village school plan", author: "Test Author", warnings: ["1 hidden slide was left out."] });
  });
  it("inherits place, size and bullets from the layout and master", () => {
    const [title, body] = list!.shapes!.slice(-2);
    expect(title).toMatchObject({ x: 36, valign: "center" });
    expect((title!.blocks![0] as Para).mark.size).toBe(44);
    const paras = body!.blocks as Para[];
    expect(paras.map(words)[3]).toBe("తెలుగు పుస్తకాలు");
    expect(paras.map(p => p.mark.size)).toEqual([32, 28, 24, 32, 32]);
    expect(paras.every(p => p.label)).toBe(true);
    expect(paras[2]!.props.left).toBeGreaterThan(paras[1]!.props.left);
  });
  it("keeps colours, gradients, turns, links and tables", () => {
    const shapes = art!.shapes!;
    expect(shapes[0]!.fill!.stops[0]!.hex).toBe("EEF2FF");
    expect(shapes[1]!.rot).toBe(20);
    expect(shapes[2]!.fill!.stops.map(s => s.hex)).toEqual(["F59E0B", "DB2777"]);
    const text = shapes.find(s => s.blocks?.some(b => words(b as Para).startsWith("Bold")))!.blocks![0] as Para;
    expect(text.items[0]).toMatchObject({ props: { bold: true, color: "FF0000", size: 24 } });
    expect(text.items[1]).toMatchObject({ href: "https://example.com/a" });
    const table = costs!.shapes!.find(s => s.blocks?.[0]?.t === "table")!.blocks![0] as Table;
    expect(table.rows).toHaveLength(4);
    expect(table.rows[0]!.cells.map(c => words(c.blocks[0] as Para))).toEqual(["Item", "Count", "Cost"]);
    expect(picturesIn(m)[0]!.crop![0]).toBeCloseTo(0.25);
  });
  it("makes one page per slide", async () => {
    const pictures = new Map(picturesIn(m).map(p => [p, { bytes: parts[p.path]!, kind: "png" as const }]));
    const { doc, pages, drawn } = await typeset(m, { family: "auto", pageSize: "document", pictures }, env);
    expect([pages, drawn]).toEqual([4, true]);
    const bytes = await savePdf(doc);
    if (process.env.SLIDES_OUT) writeFileSync(process.env.SLIDES_OUT, bytes);
    expect(bytes.length).toBeGreaterThan(5000);
  });
  it("refuses a damaged file", () => { expect(() => readPptx({}, parse)).toThrow(/damaged/); });
});

it("turns arcs into curves that meet their end points", () => {
  const steps = pathSteps(presetPath("ellipse", 100, 50, {}));
  const ends = steps.filter(s => s.op === "C").map(s => s.p.slice(-2).map(v => Math.round(v)));
  expect(ends).toEqual([[50, 0], [100, 25], [50, 50], [0, 25]]);
  for (const n of ["roundRect", "donut", "chevron", "star5", "leftArrow", "hexagon", "unknown"]) expect(pathSteps(presetPath(n, 80, 40, {})).flatMap(s => s.p).every(Number.isFinite), n).toBe(true);
});
