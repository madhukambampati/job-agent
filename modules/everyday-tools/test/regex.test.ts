import { describe, expect, it } from "vitest";
import { asLiteral, capturingGroupNames, MAX_MATCHES, runRegex, segments, validateFlags } from "../src/regex/engine";

const ok = (r: ReturnType<typeof runRegex>) => {
  if (!r.ok) throw new Error(r.error);
  return r;
};

describe("regex engine", () => {
  it("finds all matches with g and only the first without", () => {
    expect(ok(runRegex({ pattern: "\\d+", flags: "g", text: "a1 b22 c333" })).matches.map((m) => m.text)).toEqual(["1", "22", "333"]);
    expect(ok(runRegex({ pattern: "\\d+", flags: "", text: "a1 b22" })).matches.map((m) => m.text)).toEqual(["1"]);
  });

  it("reports positions and numbered and named groups", () => {
    const r = ok(runRegex({ pattern: "(?<year>\\d{4})-(\\d{2})(?:-x)?", flags: "g", text: "on 2026-12 and 1999-01" }));
    expect(r.groupNames).toEqual(["year"]);
    expect(r.matches[0]).toMatchObject({ index: 3, end: 10, text: "2026-12" });
    expect(r.matches[0].groups).toEqual([
      { index: 1, name: "year", value: "2026", start: 3, end: 7 },
      { index: 2, name: undefined, value: "12", start: 8, end: 10 },
    ]);
  });

  it("marks groups that did not participate", () => {
    const r = ok(runRegex({ pattern: "(a)|(b)", flags: "", text: "b" }));
    expect(r.matches[0].groups[0].value).toBeUndefined();
    expect(r.matches[0].groups[1].value).toBe("b");
  });

  it("handles empty matches without looping forever", () => {
    expect(ok(runRegex({ pattern: "x*", flags: "g", text: "abc" })).matches).toHaveLength(4);
    expect(ok(runRegex({ pattern: "", flags: "gu", text: "a😀b" })).matches.map((m) => m.index)).toEqual([0, 1, 3, 4]);
  });

  it("respects flags", () => {
    expect(ok(runRegex({ pattern: "abc", flags: "gi", text: "ABC abc" })).matches).toHaveLength(2);
    expect(ok(runRegex({ pattern: "^b", flags: "gm", text: "a\nb" })).matches).toHaveLength(1);
    expect(ok(runRegex({ pattern: "a.b", flags: "s", text: "a\nb" })).matches).toHaveLength(1);
    expect(ok(runRegex({ pattern: "\\p{L}+", flags: "gu", text: "héllo wörld" })).matches.map((m) => m.text)).toEqual(["héllo", "wörld"]);
    expect(ok(runRegex({ pattern: "b", flags: "y", text: "ab" })).matches).toHaveLength(0);
  });

  it("produces replacement output with JavaScript semantics", () => {
    const r = ok(runRegex({ pattern: "(?<first>\\w+) (\\w+)", flags: "g", text: "Ada Lovelace", replacement: "$2, $<first> [$&]" }));
    expect(r.replaced).toBe("Lovelace, Ada [Ada Lovelace]");
  });

  it("explains syntax and flag errors", () => {
    const bad = runRegex({ pattern: "(", flags: "", text: "" });
    expect(bad.ok).toBe(false);
    expect(validateFlags("gx")).toMatch(/Unknown flag "x"/);
    expect(validateFlags("gg")).toMatch(/only once/);
    expect(validateFlags("uv")).toMatch(/cannot be combined/);
    expect(validateFlags("gimsuy")).toBeNull();
  });

  it("caps the number of matches", () => {
    const r = ok(runRegex({ pattern: "a", flags: "g", text: "a".repeat(MAX_MATCHES + 10) }));
    expect(r.matches).toHaveLength(MAX_MATCHES);
    expect(r.truncated).toBe(true);
  });

  it("rejects oversized text", () => {
    expect(runRegex({ pattern: "a", flags: "", text: "a".repeat(1_000_001) }).ok).toBe(false);
  });
});

describe("capturingGroupNames", () => {
  it("ignores escaped brackets, classes and non-capturing groups", () => {
    expect(capturingGroupNames("\\((a)[(](?:b)(?<n>c)(?=d)(?<!e)(f)")).toEqual([undefined, "n", undefined]);
  });
});

describe("segments", () => {
  it("splits text into plain and matched parts", () => {
    const r = ok(runRegex({ pattern: "b+", flags: "g", text: "abbcb" }));
    expect(segments("abbcb", r.matches)).toEqual([{ text: "a" }, { text: "bb", match: 0 }, { text: "c" }, { text: "b", match: 1 }]);
  });
});

describe("asLiteral", () => {
  it("escapes slashes, keeps existing escapes, and handles the empty pattern", () => {
    expect(asLiteral("a//b", "g")).toBe("/a\\/\\/b/g");
    expect(asLiteral("a\\/b", "")).toBe("/a\\/b/");
    expect(asLiteral("", "i")).toBe("/(?:)/i");
    expect(new RegExp(asLiteral("x/y", "").slice(1, -1)).test("x/y")).toBe(true);
  });
});
