import { describe, expect, it } from "vitest";
import { CSS_PAGES, defaultsOf, fromHsl, paletteOf, readable, styleOf, toHsl } from "../src/engine/css";
import { optimizeSvg } from "../src/engine/more3";
import { PREVIEW_PAGES } from "../src/meta";

describe("CSS generators", () => {
  it("each page has a generator and writes complete CSS", () => {
    expect(PREVIEW_PAGES.map(p => p.id).sort()).toEqual(Object.keys(CSS_PAGES).sort());
    for (const p of Object.values(CSS_PAGES)) expect(p.css(defaultsOf(p))).not.toMatch(/undefined|NaN/);
    const g = CSS_PAGES["css-gradient-generator"]!;
    expect(g.css({ ...defaultsOf(g), type: "conic", at: 25 })).toBe("background: conic-gradient(from 135deg, #4f46e5, #db2777 90deg, #f59e0b);");
    expect(styleOf("color: red;\ntext-shadow: 1px 1px blue;")).toEqual({ color: "red", "text-shadow": "1px 1px blue" });
  });
  it("converts colours there and back", () => {
    for (const c of ["#1d4ed8", "#ffffff", "#000000", "#7f7f7f", "#db2777"]) expect(fromHsl(...toHsl(c))).toBe(c);
    expect(paletteOf("#ff0000")[2]!.colours).toEqual(["#ff0000", "#00ffff"]);
    expect(readable("#ffff00")).toBe("#000000"); expect(readable("#1d4ed8")).toBe("#ffffff");
  });
});
describe("SVG optimizer", () => {
  it("keeps packed arc flags, carries and text", () => {
    expect(optimizeSvg('<svg><path d="M1.23456 2 a1 1 0 01.56789.5 L 0.9999 1.9999"/></svg>', 2)).toBe('<svg><path d="M1.23 2a1 1 0 01.57.5L0.99 1.99"/></svg>');
    expect(optimizeSvg('<svg><text x="1"> a  b </text>\n <g/></svg>', 2)).toContain("> a  b </text>\n");
  });
  it("removes editor data but not lookalikes", () => {
    const t = optimizeSvg('<?xml version="1.0"?><!-- x --><svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="i" inkscape:version="1">\n<sodipodi:namedview id="a"><inkscape:grid/></sodipodi:namedview><metadata>q</metadata><g aria-label="a > b  c"/></svg>', 2);
    expect(t).toBe('<svg xmlns="http://www.w3.org/2000/svg"><g aria-label="a > b  c"/></svg>');
    expect(() => optimizeSvg("<p>", 2)).toThrow();
  });
});
