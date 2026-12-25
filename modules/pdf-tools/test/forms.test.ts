import { degrees, PDFDocument } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";
import { drawMarks, fillForm, inkOf, judgePage, readForm } from "../src/engine/forms";

async function form() {
  const doc = await PDFDocument.create(), a = doc.addPage([400, 600]), b = doc.addPage([400, 600]), f = doc.getForm();
  const note = f.createTextField("part.lastNote"); note.enableMultiline(); note.addToPage(b, { x: 20, y: 300, width: 200, height: 80 });
  const ok = f.createCheckBox("agree"); ok.addToPage(a, { x: 20, y: 200, width: 15, height: 15 });
  f.createTextField("full_name").addToPage(a, { x: 20, y: 500, width: 200, height: 20 });
  const g = f.createRadioGroup("size"); g.addOptionToPage("small", a, { x: 20, y: 400, width: 12, height: 12 }); g.addOptionToPage("big", a, { x: 60, y: 400, width: 12, height: 12 });
  const d = f.createDropdown("town"); d.addOptions(["Guntur", "Vizag"]); d.addToPage(a, { x: 20, y: 300, width: 100, height: 20 });
  return PDFDocument.load(await doc.save());
}
describe("PDF forms", () => {
  it("lists fields in reading order with readable labels", async () => {
    const f = readForm(await form());
    expect(f.map(x => [x.label, x.kind, x.page])).toEqual([["full name", "text", 0], ["size", "choice", 0], ["town", "choice", 0], ["agree", "check", 0], ["last Note", "text", 1]]);
  });
  it("fills and flattens", async () => {
    const doc = await form(), v = new Map<string, string | boolean | string[]>([["full_name", "Asha Rao"], ["agree", true], ["size", ["big"]], ["town", ["Vizag"]], ["part.lastNote", "one\ntwo"]]);
    await fillForm(doc, v, false);
    const again = await PDFDocument.load(await doc.save());
    expect(readForm(again).map(x => x.value)).toEqual(["Asha Rao", ["big"], ["Vizag"], true, "one\ntwo"]);
    await fillForm(again, new Map(), true); expect(again.getForm().getFields()).toHaveLength(0);
    await expect(fillForm(await form(), new Map([["full_name", "ఆశ"]]), false)).rejects.toThrow(/Latin/);
  });
});
it("puts marks on upright and turned pages without failing", async () => {
  const doc = await PDFDocument.create(); for (const r of [0, 90, 180, 270]) doc.addPage([300, 200]).setRotation(degrees(r));
  let drawn = 0;
  const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="), c => c.charCodeAt(0));
  for (const page of [0, 1, 2, 3]) await drawMarks(doc, [{ kind: "text", page, color: "#112233", at: [10, 10], text: "Hi\nహాయ్", size: 12 }, { kind: "highlight", page, color: "#ffff00", from: [10, 10], to: [50, 30], width: 1 }, { kind: "arrow", page, color: "#ff0000", from: [10, 10], to: [90, 90], width: 2 }, { kind: "pen", page, color: "#ff0000", points: [[1, 1], [5, 5], [9, 2]], width: 2 }], async () => { drawn++; return { png, w: 20, h: 14, ascent: 11 }; });
  expect(drawn).toBe(4); expect((await doc.save()).length).toBeGreaterThan(1000);
});
it("measures ink against the paper's own colour", () => {
  const page = (paper: number, dark: number) => { const d = new Uint8ClampedArray(4000).fill(paper); for (let i = 0; i < dark * 4; i++) d[i] = 20; return d; };
  expect(inkOf(page(255, 0))).toBe(0); expect(inkOf(page(215, 0))).toBe(0); expect(inkOf(page(215, 10))).toBeCloseTo(10);
});

it("only a page with nothing on it is blank", () => {
  const p = { text: "", extras: false, pictures: false, ink: 0, faint: 0 }, state = (x: Partial<typeof p> | { text: null }) => judgePage({ ...p, ...x }).state;
  expect(state({})).toBe("blank"); expect(state({ text: " \n" })).toBe("blank");
  expect(state({ text: "7" })).toBe("keep"); expect(state({ text: null })).toBe("keep"); expect(state({ extras: true })).toBe("keep"); expect(state({ ink: 2.1 })).toBe("keep");
  expect(state({ ink: 0.01 })).toBe("unsure"); expect(state({ faint: 0.01 })).toBe("unsure"); expect(state({ pictures: true })).toBe("unsure");
});
