import { describe, expect, test } from "vitest";
import {
  centredCrop, checkStandards, clampCrop, cleanInk, describeRequirement, EMPTY_CUSTOM, edgeStats, fitInside, inkBounds, layoutSheet, otsu,
  parseCustom, printPixels, standardById, STANDARDS, summary, validate, type FileFacts,
} from "../src/engine";

const facts = (o: Partial<FileFacts>): FileFacts => ({ kind: "jpeg", bytes: 100_000, width: 600, height: 600, dpi: null, pages: null, ...o });

/** An RGBA image filled with grey level `g`. */
function image(w: number, h: number, g = 255) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < d.length; i += 4) d.set([g, g, g, 255], i);
  return d;
}
function paint(d: Uint8ClampedArray, w: number, x0: number, y0: number, x1: number, y1: number, g: number) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) d.set([g, g, g, 255], (y * w + x) * 4);
}

describe("standards registry", () => {
  test("a shape range accepts any size inside it (Australia: 35–40 × 45–50 mm)", () => {
    const au = standardById("australia-passport-print")!;
    const facts = (width: number, height: number): FileFacts => ({ kind: "jpeg", bytes: 1000, width, height, dpi: null, pages: null });
    expect(validate(au.requirement!, facts(350, 450)).find((c) => c.id === "pixels")?.status).toBe("pass");
    expect(validate(au.requirement!, facts(400, 450)).find((c) => c.id === "pixels")?.status).toBe("pass");
    expect(validate(au.requirement!, facts(350, 500)).find((c) => c.id === "pixels")?.status).toBe("pass");
    expect(validate(au.requirement!, facts(500, 500)).find((c) => c.id === "pixels")?.status).toBe("fail");
  });

  test("every standard is sourced, dated and consistent", () => {
    expect(checkStandards()).toEqual([]);
    for (const s of STANDARDS) expect(new URL(s.source.url).hostname).toMatch(/(travel\.state\.gov|gov\.uk|passportindia\.gov\.in|canada\.ca|passports\.gov\.au)$/);
    // Canada forbids any change to the photo, so the tool only checks a copy.
    expect(standardById("canada-passport-print")!.editing).toBe("check");
  });
  test("keep printed US, Canadian and Australian photos in check-only mode", () => {
    for (const id of ["us-passport-print", "canada-passport-print", "australia-passport-print"]) {
      const standard = standardById(id)!;
      expect(standard.editing).toBe("check");
      expect(standard.source.checked >= "2026-12-12").toBe(true);
    }
    expect(standardById("canada-passport-print")!.rules.join(" ")).toMatch(/guarantor/);
    expect(standardById("australia-passport-print")!.rules.join(" ")).toMatch(/under 3/);
  });
  test("India's PSK photo exception is age-qualified and linked to current instructions", () => {
    const india = standardById("india-passport-print")!;
    expect(india.rules.join(" ")).toMatch(/aged 4 and above/);
    expect(india.rules.join(" ")).toMatch(/Children below 4 must bring/);
    expect(india.additionalSources?.[0]?.url).toBe("https://www.passportindia.gov.in/psp/ApplyReissue");
  });
  test("catches broken entries", () => {
    const bad = { ...STANDARDS[0]!, id: "x", source: { url: "http://x", title: "", checked: "05/12/2026" }, print: undefined, requirement: { minBytes: 10, maxBytes: 5 }, rules: [] };
    expect(checkStandards([bad, bad]).length).toBeGreaterThanOrEqual(5);
  });
  test("print sizes convert to pixels at 300 DPI", () => {
    expect(printPixels(standardById("us-passport-print")!.print!)).toEqual({ width: 602, height: 602 });
    expect(printPixels(standardById("india-passport-print")!.print!)).toEqual({ width: 413, height: 531 });
  });
});

describe("validate", () => {
  const uk = standardById("uk-passport-digital")!.requirement!;
  test("passes a file that meets every stated requirement", () => {
    const c = validate(uk, facts({ width: 600, height: 750, bytes: 60 * 1024 }));
    expect(c.map((x) => x.status)).toEqual(["pass", "pass"]);
    expect(summary(c)).toBe("pass");
  });
  test("reports each failure", () => {
    const c = validate(uk, facts({ width: 599, height: 750, bytes: 40_000 }));
    expect(summary(c)).toBe("fail");
    expect(c.find((x) => x.id === "pixels")!.detail).toContain("width must be at least 600");
    expect(c.find((x) => x.id === "size")!.status).toBe("fail");
  });
  test("formats, exact size, aspect, DPI and pages", () => {
    const r = { formats: ["jpeg" as const], widthPx: 200, heightPx: 230, dpi: 200, maxPages: 2 };
    expect(summary(validate(r, facts({ width: 200, height: 230, dpi: 200, pages: 1 })))).toBe("pass");
    const c = validate(r, facts({ kind: "png", width: 200, height: 231, dpi: null }));
    expect(c.find((x) => x.id === "format")!.status).toBe("fail");
    expect(c.find((x) => x.id === "dpi")!.status).toBe("unknown");
    expect(validate({ maxPages: 2 }, facts({ kind: "pdf", pages: 3 }))[0]!.status).toBe("fail");
    expect(validate({ maxPages: 1 }, facts({ kind: "tiff", pages: 3 }))[0]!.status).toBe("fail");
    for (const kind of ["text", "unknown", "tiff", "pdf"]) {
      expect(summary(validate({ maxPages: 1 }, facts({ kind, pages: null })))).toBe("unknown");
    }
    expect(validate({ aspect: [35, 45] }, facts({ width: 413, height: 531 }))[0]!.status).toBe("pass");
    expect(validate({ aspect: [35, 45] }, facts({ width: 413, height: 413 }))[0]!.status).toBe("fail");
    expect(validate({ widthPx: 10 }, facts({ width: null, height: null }))[0]!.status).toBe("unknown");
  });
});

describe("custom requirements", () => {
  test("parses fields with the compressor's KB counting", () => {
    const { requirement, errors } = parseCustom({ ...EMPTY_CUSTOM, formats: ["jpeg"], minKb: "20", maxKb: "50", widthPx: "200", heightPx: "230" });
    expect(errors).toEqual({});
    expect(requirement).toEqual({ formats: ["jpeg"], minBytes: 20480, maxBytes: 50000, widthPx: 200, heightPx: 230 });
    expect(describeRequirement(requirement)).toContain("Exactly 200 × 230 pixels");
  });
  test("flags nonsense", () => {
    const { errors } = parseCustom({ ...EMPTY_CUSTOM, minKb: "60", maxKb: "50", widthPx: "2.5", dpi: "abc" });
    expect(Object.keys(errors).sort()).toEqual(["dpi", "minKb", "widthPx"]);
  });
});

describe("pixels", () => {
  test("centred crops have the requested shape and stay inside", () => {
    expect(centredCrop(1000, 800, 1)).toEqual({ x: 100, y: 0, width: 800, height: 800 });
    const r = centredCrop(800, 1000, 35 / 45);
    expect(r.width / r.height).toBeCloseTo(35 / 45, 2);
    const c = clampCrop({ x: 900, y: -50, width: 5000, height: 5000 }, 1000, 800, 1);
    expect(c).toEqual({ x: 200, y: 0, width: 800, height: 800 });
  });
  test("edge statistics tell a white background from a dark one", () => {
    const w = 100, h = 100, white = image(w, h, 250), dark = image(w, h, 60);
    paint(white, w, 30, 20, 70, 100, 90); // a "person" in the middle
    expect(edgeStats(white, w, h).brightness).toBeGreaterThan(0.95);
    expect(edgeStats(dark, w, h).brightness).toBeLessThan(0.3);
    expect(edgeStats(white, w, h).variation).toBeLessThan(0.02);
  });
  test("finds and cleans ink", () => {
    const w = 200, h = 100, d = image(w, h, 225); // greyish paper
    paint(d, w, 40, 30, 160, 60, 40); // the signature
    d.set([150, 150, 150, 255], (5 * w + 5) * 4); // a speck of dust
    const t = otsu(d, w * h);
    expect(t).toBeGreaterThan(40);
    expect(t).toBeLessThan(225);
    const b = inkBounds(d, w, h, t, 0)!;
    expect(b).toEqual({ x: 40, y: 30, width: 120, height: 30 });
    cleanInk(d, w * h, t);
    expect([...d.subarray(0, 3)]).toEqual([255, 255, 255]);
    expect([...d.subarray((40 * w + 50) * 4, (40 * w + 50) * 4 + 3)]).toEqual([0, 0, 0]);
    expect(inkBounds(image(10, 10), 10, 10, 128)).toBeNull();
  });
  test("fits without stretching", () => {
    expect(fitInside(400, 100, 140, 60)).toEqual({ scale: 0.35, x: 0, y: 12, width: 140, height: 35 });
  });
});

describe("print sheets", () => {
  test("a 4 × 6 print holds 2 × 2 inch photos at their exact size, with margins", () => {
    const l = layoutSheet(51, 51, "4x6");
    expect(l.copies.length).toBe(2);
    expect(l.photoW).toBe(602);
    expect([l.width, l.height]).toEqual([1200, 1800]);
    for (const c of l.copies) {
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.x + l.photoW).toBeLessThanOrEqual(l.width);
      expect(c.y + l.photoH).toBeLessThanOrEqual(l.height);
    }
  });
  test("35 × 45 mm photos fit more on A4 and never overlap", () => {
    const l = layoutSheet(35, 45, "a4");
    expect(l.copies.length).toBeGreaterThanOrEqual(20);
    const ys = new Set(l.copies.map((c) => c.y));
    const xs = [...new Set(l.copies.map((c) => c.x))].sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++) expect(xs[i]! - xs[i - 1]!).toBeGreaterThanOrEqual(l.photoW);
    expect(ys.size).toBeGreaterThan(1);
  });
});

test("each published passport profile checks its own dimensions, format and editing boundary", () => {
  const pairs = [
    ["us-passport-print", {width:600,height:600}, {width:450}],
    ["us-passport-online", {kind:"heic",bytes:100000}, {kind:"pdf"}],
    ["uk-passport-digital", {width:600,height:750}, {width:599}],
    ["india-passport-print", {width:350,height:450}, {height:350}],
    ["canada-passport-print", {width:500,height:700}, {height:500}],
    ["australia-passport-print", {width:350,height:500}, {width:300}],
  ] as const;
  for (const [id, good, bad] of pairs) {
    const st = standardById(id)!;
    expect(st.editing, id).toBe(id === "india-passport-print" ? "crop" : "check");
    expect(summary(validate(st.requirement!, facts(good))), id).toBe("pass");
    expect(summary(validate(st.requirement!, facts({...good,...bad}))), id).toBe("fail");
  }
  for (const id of ["us-passport-online","uk-passport-digital"]) {
    const limits = standardById(id)!.requirement!;
    for (const bytes of [1000,10_000_001]) expect(summary(validate(limits, facts({height:750,bytes})))).toBe("fail");
  }
});
