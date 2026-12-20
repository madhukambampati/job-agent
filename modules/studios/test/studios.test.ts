import { describe, expect, it } from "vitest";
import * as px from "../src/photo/engine";
import { LAYOUTS, cellRects, coverSource, layoutById } from "../src/collage/engine";
import * as M from "../src/design/model";
import { TEMPLATES } from "../src/design/templates";

const solid = (w: number, h: number, rgba: [number, number, number, number]) => px.blank(w, h, rgba);
const at = (p: px.Pixels, x: number, y: number) => [...p.data.subarray((y * p.width + x) * 4, (y * p.width + x) * 4 + 4)];

describe("photo engine", () => {
  it("leaves pixels unchanged with neutral adjustments and changes them predictably otherwise", () => {
    const p = solid(4, 4, [100, 150, 200, 255]);
    expect(at(px.adjust(p, px.NO_ADJUSTMENTS), 0, 0)).toEqual([100, 150, 200, 255]);
    expect(at(px.adjust(p, { ...px.NO_ADJUSTMENTS, exposure: 1 }), 0, 0)).toEqual([200, 255, 255, 255]);
    const grey = at(px.adjust(p, { ...px.NO_ADJUSTMENTS, saturation: -100 }), 0, 0);
    expect(grey[0]).toBe(grey[1]);
    expect(grey[1]).toBe(grey[2]);
    const bright = at(px.adjust(p, { ...px.NO_ADJUSTMENTS, brightness: 50 }), 0, 0);
    expect(bright[0]).toBeGreaterThan(100);
    const warm = at(px.adjust(p, { ...px.NO_ADJUSTMENTS, temperature: 100 }), 0, 0);
    expect(warm[0]).toBeGreaterThan(100);
    expect(warm[2]).toBeLessThan(200);
    // A full hue turn of 180° and back returns close to the original.
    const back = px.adjust(px.adjust(p, { ...px.NO_ADJUSTMENTS, hue: 180 }), { ...px.NO_ADJUSTMENTS, hue: -180 });
    at(back, 0, 0).slice(0, 3).forEach((v, i) => expect(Math.abs(v - [100, 150, 200][i])).toBeLessThanOrEqual(3));
    expect(at(p, 0, 0)).toEqual([100, 150, 200, 255]); // input untouched
  });

  it("applies filters with strength and keeps alpha", () => {
    const p = solid(2, 2, [200, 100, 50, 128]);
    const g = at(px.filter(p, "grayscale"), 0, 0);
    expect(g[0]).toBe(g[2]);
    expect(g[3]).toBe(128);
    expect(at(px.filter(p, "invert"), 0, 0)).toEqual([55, 155, 205, 128]);
    const half = at(px.filter(p, "invert", 0.5), 0, 0);
    expect(half[0]).toBe(128);
  });

  it("stretches a low-contrast image with auto levels", () => {
    const p = px.blank(10, 1);
    for (let x = 0; x < 10; x++) p.data.set([100 + x * 5, 100 + x * 5, 100 + x * 5, 255], x * 4);
    const out = px.autoLevels(p, 0);
    expect(at(out, 0, 0)[0]).toBe(0);
    expect(at(out, 9, 0)[0]).toBe(255);
  });

  it("blurs an edge, sharpens it back toward contrast, and pixelates into blocks", () => {
    const p = px.blank(20, 20);
    for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) p.data.set(x < 10 ? [0, 0, 0, 255] : [255, 255, 255, 255], (y * 20 + x) * 4);
    const b = px.blur(p, 3);
    expect(at(b, 9, 10)[0]).toBeGreaterThan(0);
    expect(at(b, 9, 10)[0]).toBeLessThan(255);
    expect(at(b, 0, 10)[0]).toBe(0);
    const s = px.sharpen(b, 2, 1.5, 0);
    expect(at(s, 8, 10)[0]).toBeLessThanOrEqual(at(b, 8, 10)[0]);
    const pix = px.pixelate(p, 20);
    expect(at(pix, 0, 0)[0]).toBe(128); // average of half black, half white
    expect(at(pix, 19, 19)[0]).toBe(128);
  });

  it("selects by colour (contiguous and global) and finds a plain background", () => {
    const p = solid(10, 10, [255, 255, 255, 255]);
    for (let y = 3; y < 7; y++) for (let x = 3; x < 7; x++) p.data.set([200, 0, 0, 255], (y * 10 + x) * 4);
    p.data.set([200, 0, 0, 255], 0); // a separate red pixel in the corner
    const wand = px.selectByColour(p, 4, 4, 5, true);
    expect(px.maskCoverage(wand)).toBeCloseTo(16 / 100);
    const global = px.selectByColour(p, 4, 4, 5, false);
    expect(px.maskCoverage(global)).toBeCloseTo(17 / 100);
    const bg = px.backgroundMask(p, 10);
    expect(bg.colour).toEqual([255, 255, 255]);
    expect(bg.mask.data[5 * 10 + 5]).toBe(0); // subject kept
    expect(bg.mask.data[1 * 10 + 1]).toBe(255);
    const cut = px.eraseMasked(p, bg.mask);
    expect(at(cut, 1, 1)[3]).toBe(0);
    expect(at(cut, 5, 5)[3]).toBe(255);
  });

  it("blends through masks, feathers edges, and paints dabs", () => {
    const a = solid(10, 10, [0, 0, 0, 255]);
    const b = solid(10, 10, [255, 255, 255, 255]);
    const m = px.rectMask(10, 10, { x: 0, y: 0, w: 5, h: 10 });
    const out = px.applyMasked(a, b, m);
    expect(at(out, 2, 2)[0]).toBe(255);
    expect(at(out, 7, 2)[0]).toBe(0);
    const f = px.featherMask(m, 3);
    expect(f.data[4]).toBeLessThan(255);
    expect(f.data[4]).toBeGreaterThan(0);
    expect(px.maskCoverage(px.invertMask(m))).toBeCloseTo(0.5);
    const mm = px.emptyMask(10, 10);
    px.dabMask(mm, 5, 5, 2, 255, 1);
    expect(mm.data[5 * 10 + 5]).toBe(255);
    expect(mm.data[0]).toBe(0);
    px.dabMask(mm, 5, 5, 2, 0, 1);
    expect(mm.data[5 * 10 + 5]).toBe(0);
    const canvas = px.blank(10, 10);
    for (const [x, y] of px.strokePoints(1, 5, 8, 5, 1)) px.dabPaint(canvas, x, y, 1, [0, 128, 255, 255], 1);
    expect(at(canvas, 5, 5)).toEqual([0, 128, 255, 255]);
    expect(at(canvas, 5, 0)[3]).toBe(0);
  });

  it("crops, rotates, flips and resizes exactly", () => {
    const p = px.blank(3, 2);
    p.data.set([255, 0, 0, 255], 0); // top-left red
    expect(px.rotate90(p, 1).width).toBe(2);
    expect(at(px.rotate90(p, 1), 1, 0)).toEqual([255, 0, 0, 255]); // top-left → top-right
    expect(at(px.rotate90(p, 2), 2, 1)).toEqual([255, 0, 0, 255]);
    expect(at(px.rotate90(p, 3), 0, 2)).toEqual([255, 0, 0, 255]);
    expect(at(px.flip(p, "horizontal"), 2, 0)).toEqual([255, 0, 0, 255]);
    expect(at(px.flip(p, "vertical"), 0, 1)).toEqual([255, 0, 0, 255]);
    const c = px.crop(p, { x: 0, y: 0, w: 1, h: 1 });
    expect([c.width, c.height]).toEqual([1, 1]);
    const big = px.resize(solid(4, 4, [10, 20, 30, 255]), 9, 7);
    expect([big.width, big.height]).toEqual([9, 7]);
    expect(at(big, 4, 3)).toEqual([10, 20, 30, 255]);
    const half = px.resize(solid(8, 8, [10, 20, 30, 255]), 4, 4);
    expect(at(half, 1, 1)).toEqual([10, 20, 30, 255]);
    // Downscaling transparent edges doesn't darken colour.
    const edge = px.blank(2, 1);
    edge.data.set([255, 255, 255, 255], 0);
    const e1 = px.resize(edge, 1, 1);
    expect(at(e1, 0, 0)).toEqual([255, 255, 255, 128]);
    expect(() => px.resize(p, 0, 5)).toThrow();
    expect(() => px.blank(9000, 10)).toThrow();
    expect(px.fitSize(4000, 3000, 1000, 1000)).toEqual({ width: 1000, height: 750 });
    expect(px.fitSize(400, 300, 1000, 1000)).toEqual({ width: 400, height: 300 });
    expect(px.parseHex("#0f8")).toEqual([0, 255, 136]);
    expect(px.parseHex("nope")).toBeNull();
  });
});

describe("collage engine", () => {
  it("tiles every layout without overlaps and with exact gaps and padding", () => {
    for (const l of LAYOUTS) {
      const rects = cellRects(l, 1080, 1080, 12, 20);
      expect(rects).toHaveLength(l.cells.length);
      for (const r of rects) {
        expect(r.x).toBeGreaterThanOrEqual(20);
        expect(r.y).toBeGreaterThanOrEqual(20);
        expect(r.x + r.w).toBeLessThanOrEqual(1060);
        expect(r.y + r.h).toBeLessThanOrEqual(1060);
      }
      for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i], b = rects[j];
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(overlap, `${l.id} cells ${i} and ${j}`).toBe(false);
      }
    }
    const two = cellRects(layoutById("2-side")!, 1000, 500, 10, 0);
    expect(two[1].x - (two[0].x + two[0].w)).toBe(10);
    expect(two[0].x).toBe(0);
    expect(two[1].x + two[1].w).toBe(1000);
    expect(() => cellRects(layoutById("9-grid")!, 100, 100, 60, 0)).toThrow();
  });

  it("covers a cell without stretching, with focus and zoom", () => {
    const s = coverSource(4000, 3000, 1000, 1000);
    expect(s.w).toBe(3000);
    expect(s.h).toBe(3000);
    expect(s.x).toBe(500);
    const left = coverSource(4000, 3000, 1000, 1000, 0, 0.5);
    expect(left.x).toBe(0);
    const z = coverSource(4000, 3000, 1000, 1000, 0.5, 0.5, 2);
    expect(z.w).toBe(1500);
    expect(z.w / z.h).toBeCloseTo(1);
  });
});

describe("design model", () => {
  const twoBoxes = () => {
    let d = M.blankDoc(1000, 800);
    const a = M.makeElement("rect", d, { x: 100, y: 100, w: 100, h: 50 });
    const b = M.makeElement("rect", d, { x: 400, y: 300, w: 200, h: 100 });
    d = M.addElement(M.addElement(d, 0, a), 0, b);
    return { d, a, b };
  };

  it("aligns one element to the page and several to their selection", () => {
    const { d, a, b } = twoBoxes();
    const page = { x: 0, y: 0, w: 1000, h: 800 };
    const one = M.moveElements(d, 0, M.alignMoves(d.pages[0].elements, [a.id], "hcenter", page));
    expect(one.pages[0].elements[0].x).toBe(450);
    const left = M.moveElements(d, 0, M.alignMoves(d.pages[0].elements, [a.id, b.id], "left", page));
    expect(left.pages[0].elements.map((e) => e.x)).toEqual([100, 100]);
    const bottom = M.moveElements(d, 0, M.alignMoves(d.pages[0].elements, [a.id, b.id], "bottom", page));
    expect(bottom.pages[0].elements.map((e) => e.y + e.h)).toEqual([400, 400]);
  });

  it("distributes evenly and snaps to edges, centres and the grid", () => {
    let d = M.blankDoc(1000, 1000);
    const els = [0, 150, 700].map((x) => M.makeElement("rect", d, { x, y: 0, w: 100, h: 100 }));
    for (const e of els) d = M.addElement(d, 0, e);
    const out = M.moveElements(d, 0, M.distributeMoves(d.pages[0].elements, els.map((e) => e.id), "horizontal"));
    expect(out.pages[0].elements.map((e) => e.x)).toEqual([0, 350, 700]);
    const page = { x: 0, y: 0, w: 1000, h: 1000 };
    const snap = M.snapMove({ x: 0, y: 0, w: 100, h: 100 }, [], page, 447, 10, 6);
    expect(snap.dx).toBe(450); // centre snaps to the page centre at 500
    expect(snap.guides).toContainEqual({ axis: "x", at: 500 });
    const grid = M.snapMove({ x: 0, y: 0, w: 100, h: 100 }, [], page, 233, 233, 2, 50);
    expect([grid.dx, grid.dy]).toEqual([250, 250]);
  });

  it("resizes from handles, keeping the ratio with Shift", () => {
    const b = { x: 100, y: 100, w: 200, h: 100 };
    expect(M.resizeBox(b, "e", 50, 0, false)).toEqual({ x: 100, y: 100, w: 250, h: 100 });
    expect(M.resizeBox(b, "nw", -20, -20, false)).toEqual({ x: 80, y: 80, w: 220, h: 120 });
    const r = M.resizeBox(b, "se", 200, 0, true);
    expect(r.w / r.h).toBeCloseTo(2);
    expect(M.resizeBox(b, "w", 500, 0, false).w).toBe(1);
  });

  it("undoes, redoes and records a drag as one step", () => {
    const { d, a } = twoBoxes();
    let h = M.initHistory(d);
    h = M.commit(h, M.updateElements(h.present, 0, [a.id], () => ({ fill: "#ff0000" })));
    const start = h.present;
    for (let i = 0; i < 10; i++) h = M.replace(h, M.moveElements(h.present, 0, new Map([[a.id, { dx: 1, dy: 0 }]])));
    h = M.commitFrom(h, start);
    expect(h.past).toHaveLength(2);
    expect(h.present.pages[0].elements[0].x).toBe(110);
    h = M.undo(h);
    expect(h.present.pages[0].elements[0].x).toBe(100);
    h = M.undo(h);
    expect((h.present.pages[0].elements[0] as { fill: string }).fill).toBe("#0f766e");
    h = M.redo(M.redo(h));
    expect(h.present.pages[0].elements[0].x).toBe(110);
    expect(M.undo(M.initHistory(d)).present).toBe(d);
  });

  it("groups, duplicates groups, reorders, locks and manages pages", () => {
    const { d, a, b } = twoBoxes();
    const g = M.group(d, 0, [a.id, b.id]);
    expect(M.expandToGroups(g.pages[0].elements, [a.id])).toEqual([a.id, b.id]);
    const dup = M.duplicateElements(g, 0, [a.id, b.id]);
    const copies = dup.doc.pages[0].elements.slice(2);
    expect(copies[0].groupId).toBe(copies[1].groupId);
    expect(copies[0].groupId).not.toBe(g.pages[0].elements[0].groupId);
    expect(M.ungroup(g, 0, [a.id, b.id]).pages[0].elements.every((e) => !e.groupId)).toBe(true);
    expect(M.reorder(d, 0, [a.id], "front").pages[0].elements.map((e) => e.id)).toEqual([b.id, a.id]);
    expect(M.reorder(d, 0, [b.id], "backward").pages[0].elements.map((e) => e.id)).toEqual([b.id, a.id]);
    const locked = M.updateElements(d, 0, [a.id], () => ({ locked: true }));
    expect(M.updateElements(locked, 0, [a.id], () => ({ x: 900 }))).toBe(locked);
    const changed = M.updateElements(locked, 0, [a.id, b.id], () => ({ x: 910 }));
    expect(changed.pages[0].elements.map(e => e.x)).toEqual([100, 910]);
    const visible = M.toggleLayer(locked, 0, a.id, "hidden");
    expect(visible.pages[0].elements[0]).toMatchObject({ locked: true, hidden: true });
    const unlocked = M.toggleLayer(visible, 0, a.id, "locked");
    expect(M.updateElements(unlocked, 0, [a.id], () => ({ x: 123 })).pages[0].elements[0].x).toBe(123);
    expect(M.removeElements(locked, 0, [a.id, b.id]).pages[0].elements.map((e) => e.id)).toEqual([a.id]);
    expect(M.moveElements(locked, 0, new Map([[a.id, { dx: 50, dy: 0 }]])).pages[0].elements[0].x).toBe(100);
    const p2 = M.addPage(d, 0, 0);
    expect(p2.pages).toHaveLength(2);
    expect(p2.pages[1].elements[0].id).not.toBe(a.id);
    expect(M.removePage(M.blankDoc(), 0).pages).toHaveLength(1);
    expect(M.movePage(p2, 1, 0).pages[0].id).toBe(p2.pages[1].id);
    const scaled = M.resizeDoc(d, 500, 400, true);
    expect(scaled.pages[0].elements[0]).toMatchObject({ x: 50, y: 50, w: 50, h: 25 });
    expect(() => M.resizeDoc(d, 5, 5, false)).toThrow();
  });

  it("writes escaped SVG with wrapped text and rotation", () => {
    let d = M.blankDoc(500, 500, "A <b> & c");
    d = M.addElement(d, 0, M.makeElement("text", d, { text: "<script>alert(1)</script> & more words here", w: 120, rotation: 30 } as Partial<M.Element>));
    const svg = M.pageToSvg(d, 0);
    expect(svg).not.toContain("<script>");
    expect(svg).toContain("&lt;script&gt;");
    expect(svg).toContain("A &lt;b&gt; &amp; c");
    expect(svg).toContain("rotate(30");
    expect((svg.match(/<tspan/g) ?? []).length).toBeGreaterThan(1);
    expect(M.wrapText("one two three", 1000, 10)).toEqual(["one two three"]);
    expect(M.wrapText("a\nb", 1000, 10)).toEqual(["a", "b"]);
    expect(M.bounds({ x: 0, y: 0, w: 100, h: 0, rotation: 90 })).toMatchObject({ w: expect.closeTo(0, 5), h: expect.closeTo(100, 5) });
  });

  it("round-trips projects and refuses unsafe or malformed files", () => {
    const { d } = twoBoxes();
    const back = M.parseDoc(M.serializeDoc(d));
    expect(back.pages[0].elements).toHaveLength(2);
    expect(back.width).toBe(1000);
    const withImg = M.addElement(d, 0, M.makeElement("image", d, { src: "https://evil.example/x.png" } as Partial<M.Element>));
    expect(() => M.parseDoc(M.serializeDoc(withImg))).toThrow(/embedded/);
    const svgImg = M.addElement(d, 0, M.makeElement("image", d, { src: "data:image/svg+xml;base64,AAAA" } as Partial<M.Element>));
    expect(() => M.parseDoc(M.serializeDoc(svgImg))).toThrow(M.DocError);
    const okImg = M.addElement(d, 0, M.makeElement("image", d, { src: "data:image/png;base64,iVBORw0KGgo=" } as Partial<M.Element>));
    expect(M.parseDoc(M.serializeDoc(okImg)).pages[0].elements[2].type).toBe("image");
    const badColour = M.updateElements(d, 0, [d.pages[0].elements[0].id], () => ({ fill: "url(javascript:1)" }));
    expect(() => M.parseDoc(M.serializeDoc(badColour))).toThrow(/colour/);
    expect(() => M.parseDoc("{")).toThrow(M.DocError);
    expect(() => M.parseDoc(JSON.stringify({ format: "other" }))).toThrow(M.DocError);
    expect(() => M.parseDoc(JSON.stringify({ format: "design-studio", version: 2 }))).toThrow(/newer/);
  });
});

describe("templates", () => {
  it("are original shape-and-text designs that open cleanly and stay on the canvas", () => {
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(15);
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
    for (const t of TEMPLATES) {
      const d = t.build();
      expect([d.width, d.height], t.id).toEqual([t.width, t.height]);
      const parsed = M.parseDoc(M.serializeDoc(d)); // every value passes validation
      expect(parsed.pages.length).toBe(d.pages.length);
      for (const p of d.pages) for (const e of p.elements) {
        if (e.type === "image") expect(e.src, `${t.id} ships no images`).toBe("");
        if (t.id === "festival-poster" || e.name === "Circle" || e.name === "Glow" || e.name === "Balloon") continue; // decorative shapes may bleed off the edge
        expect(e.x + e.w, `${t.id}: ${e.name}`).toBeLessThanOrEqual(d.width + 1);
        expect(e.y + e.h, `${t.id}: ${e.name}`).toBeLessThanOrEqual(d.height + 1);
        expect(e.x, `${t.id}: ${e.name}`).toBeGreaterThanOrEqual(0);
      }
    }
  });
});
