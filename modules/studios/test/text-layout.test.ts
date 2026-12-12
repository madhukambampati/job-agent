import { describe, expect, it } from "vitest";
import { blankDoc, makeElement, type Element } from "../src/design/model";
import { fitTextSize, textCollisions, textOverflows } from "../src/design/text-layout";

describe("editable template text safety", () => {
  const base = makeElement("text", blankDoc(500, 500), { x: 10, y: 10, w: 100, h: 24, size: 20, text: "A VERY LONG HEADING THAT WRAPS" }) as Extract<Element, { type: "text" }>;
  it("detects multi-line and unbroken-word overflow and shrinks without replacing text", () => {
    expect(textOverflows(base)).toBe(true);
    const size = fitTextSize(base);
    expect(size).toBeLessThan(20);
    expect(textOverflows({ ...base, size })).toBe(false);
    const unbroken = { ...base, text: "ABCDEFGHIJKLMNOPQRSTUVWXYZ", h: 100 };
    expect(textOverflows(unbroken)).toBe(true);
    expect(textOverflows({ ...unbroken, size: fitTextSize(unbroken) })).toBe(false);
    expect(base.text).toBe("A VERY LONG HEADING THAT WRAPS");
  });
  it("warns about partial decorations while ignoring intentional enclosing backgrounds and hidden shapes", () => {
    const doc = blankDoc(500, 500), bg = makeElement("rect", doc, { x: 0, y: 0, w: 500, h: 500, name: "Background" });
    const decoration = makeElement("ellipse", doc, { x: 90, y: 15, w: 30, h: 30, name: "Circle" });
    expect(textCollisions(base, [bg, decoration])).toEqual(["Circle"]);
    expect(textCollisions(base, [bg, { ...decoration, hidden: true }])).toEqual([]);
  });
});
