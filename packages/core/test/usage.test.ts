import { beforeEach, describe, expect, it } from "vitest";
import { clearRecent, configureHandoff, favourites, isFavourite, recentTools, recordToolUse, rememberRecent, removeRecent, sendFiles, setRememberRecent, setUsageStores, takeFiles, targetsFor, toggleFavourite, HANDOFF_TTL_MS, MAX_RECENT } from "../src/index";

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m }; };

describe("favourites and recent tools", () => {
  it("removes one recent item in the selected storage without changing favourites", () => {
    for (const remembered of [false, true]) {
      setRememberRecent(remembered);
      toggleFavourite("b");
      recordToolUse("a"); recordToolUse("b"); recordToolUse("c");
      removeRecent("b");
      expect(recentTools()).toEqual(["c", "a"]);
      expect(favourites()).toContain("b");
      toggleFavourite("b");
    }
  });
  let local: ReturnType<typeof mem>, session: ReturnType<typeof mem>;
  beforeEach(() => { local = mem(); session = mem(); setUsageStores({ local, session }); });

  it("stars and unstars tools on the device", () => {
    expect(toggleFavourite("merge-pdf")).toBe(true);
    toggleFavourite("image-resizer");
    expect(favourites()).toEqual(["image-resizer", "merge-pdf"]);
    expect(toggleFavourite("merge-pdf")).toBe(false);
    expect(isFavourite("merge-pdf")).toBe(false);
    expect(local.m.get("site.favourites")).toBe('["image-resizer"]');
  });

  it("keeps recent tools for this tab only, newest first, without repeats", () => {
    for (const id of ["a", "b", "a", "c"]) recordToolUse(id);
    expect(recentTools()).toEqual(["c", "a", "b"]);
    expect(local.m.has("site.recent")).toBe(false);
    expect(session.m.has("site.recent")).toBe(true);
    for (let i = 0; i < 20; i++) recordToolUse(`t${i}`);
    expect(recentTools()).toHaveLength(MAX_RECENT);
  });

  it("remembers recent tools on the device only when asked, and forgets them when turned off", () => {
    recordToolUse("a");
    setRememberRecent(true);
    expect(rememberRecent()).toBe(true);
    expect(local.m.get("site.recent")).toBe('["a"]');
    recordToolUse("b");
    setRememberRecent(false);
    expect(local.m.has("site.recent")).toBe(false);
    expect(recentTools()).toEqual(["b", "a"]);
    clearRecent();
    expect(recentTools()).toEqual([]);
  });

  it("survives damaged or blocked storage", () => {
    local.setItem("site.favourites", "{not json");
    expect(favourites()).toEqual([]);
    setUsageStores({ local: null, session: null });
    expect(() => recordToolUse("x")).not.toThrow();
    expect(recentTools()).toEqual([]);
  });
});

describe("hand-off between tools", () => {
  const routes: string[] = [];
  configureHandoff({
    navigate: (r) => routes.push(r),
    targets: [
      { route: "/merge-pdf", name: "Merge PDF", accepts: ["application/pdf"], multiple: true },
      { route: "/pdf-ocr", name: "Scanned PDF to Text", accepts: ["application/pdf"], multiple: false },
      { route: "/image-resizer", name: "Image Resizer", accepts: ["image/*"], multiple: true, maxBytes: 3, maxFiles: 2 },
    ],
  });
  const pdf = new File(["%PDF"], "a.pdf", { type: "application/pdf" });
  const png = new File(["x"], "a.png", { type: "image/png" });

  it("offers only tools that take every file", () => {
    expect(targetsFor([pdf]).map((t) => t.route)).toEqual(["/merge-pdf", "/pdf-ocr"]);
    expect(targetsFor([pdf, pdf]).map((t) => t.route)).toEqual(["/merge-pdf"]);
    expect(targetsFor([pdf, png])).toEqual([]);
    expect(targetsFor([png], "/image-resizer")).toEqual([]);
    expect(targetsFor([png,png])).toHaveLength(1);
    expect(targetsFor([png,png,png])).toEqual([]);
    expect(targetsFor([{type:"image/png",size:3}])).toHaveLength(1);
    expect(targetsFor([png,{type:"image/png",size:3}])).toEqual([]);
    expect(targetsFor([{type:"image/png"}])).toEqual([]);
  });

  it("delivers files once, to the right page, and drops stale ones", () => {
    sendFiles("/merge-pdf", [pdf], "Compress PDF", 1000);
    expect(routes.at(-1)).toBe("/merge-pdf");
    expect(takeFiles("/split-pdf", 1001)).toBeNull();
    expect(takeFiles("/merge-pdf", 1002)?.files).toEqual([pdf]);
    expect(takeFiles("/merge-pdf", 1003)).toBeNull();
    sendFiles("/merge-pdf", [pdf], "x", 0);
    expect(takeFiles("/merge-pdf", HANDOFF_TTL_MS + 1)).toBeNull();
  });
});
