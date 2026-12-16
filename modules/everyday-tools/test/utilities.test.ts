import { describe, expect, it } from "vitest";
import { clean, convertCase, diffLines, stats, topWords } from "../src/text/engine";
import { addDays, addMonths, between, nextBirthday, parseYmd, weekday, weekdaysBetween } from "../src/dates/engine";
import { convert, display, QUANTITIES } from "../src/units/engine";
import { applyChange, change, percentOf, reverse, whatPercent } from "../src/percent/engine";
import { alphabetSize, entropyBits, generate, randomInt, SETS } from "../src/password/engine";

const d = (s: string) => parseYmd(s)!;
const q = (id: string) => QUANTITIES.find((x) => x.id === id)!;

describe("text", () => {
  it("counts graphemes, words in any script, sentences and paragraphs", () => {
    const s = stats("Héllo 👩‍👩‍👧 world. How are you?\n\nనమస్తే ప్రపంచం");
    expect(s.words).toBe(7);
    expect(s.sentences).toBe(3);
    expect(s.paragraphs).toBe(2);
    expect(stats("👩‍👩‍👧").characters).toBe(1);
    expect(stats("").words).toBe(0);
  });
  it("top words", () => expect(topWords("the cat and the hat and the bat")).toEqual([["the", 3], ["and", 2], ["bat", 1], ["cat", 1], ["hat", 1]]));
  it("cases", () => {
    expect(convertCase("hello world. new line", "sentence")).toBe("Hello world. New line");
    expect(convertCase("HELLO big world", "title")).toBe("Hello Big World");
    expect(convertCase("Hello big World", "camel")).toBe("helloBigWorld");
    expect(convertCase("helloBigWorld", "snake")).toBe("hello_big_world");
    expect(convertCase("Hello Big World", "kebab")).toBe("hello-big-world");
  });
  it("cleans lines", () => {
    const r = clean("  b  \nA\n\na\nb\n10\n9", { trimLines: true, removeBlankLines: true, removeDuplicates: true, duplicatesIgnoreCase: true, sort: "natural" });
    expect(r.text).toBe("9\n10\nA\nb");
    expect(r.removed).toBe(2);
    expect(clean("a   b\nc", { collapseSpaces: true, removeLineBreaks: true }).text).toBe("a b c");
  });
  it("diffs lines", () => {
    expect(diffLines("a\nb\nc", "a\nx\nc")).toEqual([{ op: "same", text: "a" }, { op: "add", text: "x" }, { op: "del", text: "b" }, { op: "same", text: "c" }]);
    expect(diffLines("A  b", "a b", { ignoreCase: true, ignoreSpace: true })).toEqual([{ op: "same", text: "A  b" }]);
    const big = Array.from({ length: 6000 }, (_, i) => String(i)).join("\n");
    expect(() => diffLines(big, big.replace(/^0/, "x").split("\n").reverse().join("\n"))).toThrow(/Too many lines/);
  });
});

describe("dates", () => {
  it("age the way people count it", () => {
    expect(between(d("2000-02-29"), d("2026-02-28"))).toMatchObject({ years: 26, months: 0, days: 0 });
    expect(between(d("1990-05-15"), d("2026-12-05"))).toMatchObject({ years: 36, months: 6, days: 20 });
    expect(between(d("2026-01-31"), d("2026-03-01"))).toMatchObject({ years: 0, months: 1, days: 1, totalDays: 29 });
    expect(() => between(d("2026-01-02"), d("2026-01-01"))).toThrow();
  });
  it("adds months and days, weekdays", () => {
    expect(addMonths(d("2024-01-31"), 1)).toEqual(d("2024-02-29"));
    expect(addDays(d("2026-12-31"), 1)).toEqual(d("2027-01-01"));
    expect(weekday(d("2026-12-05"))).toBe("Saturday");
    expect(weekdaysBetween(d("2026-12-01"), d("2026-12-31"))).toBe(23);
    expect(parseYmd("2026-02-30")).toBeNull();
  });
  it("next birthday", () => {
    expect(nextBirthday(d("2000-12-05"), d("2026-12-05"))).toMatchObject({ days: 0, turning: 26 });
    expect(nextBirthday(d("2000-01-01"), d("2026-12-05"))).toMatchObject({ days: 27, turning: 27 });
  });
});

describe("units", () => {
  it("exact definitions", () => {
    expect(convert(q("length"), "in", "cm", 1)).toBeCloseTo(2.54, 12);
    expect(convert(q("length"), "mi", "km", 1)).toBeCloseTo(1.609344, 12);
    expect(convert(q("mass"), "lb", "kg", 1)).toBeCloseTo(0.45359237, 12);
    expect(convert(q("temperature"), "f", "c", 98.6)).toBeCloseTo(37, 10);
    expect(convert(q("temperature"), "c", "k", -273.15)).toBeCloseTo(0, 10);
    expect(convert(q("volume"), "gal", "l", 1)).toBeCloseTo(3.785411784, 12);
    expect(convert(q("data"), "gib", "mb", 1)).toBeCloseTo(1073.741824, 9);
    expect(convert(q("area"), "acre", "m2", 1)).toBeCloseTo(4046.8564224, 9);
  });
  it("displays cleanly", () => {
    expect(display(0.1 + 0.2)).toBe((0.3).toLocaleString());
    expect(display(1e-9)).toBe("1.000000e-9");
    expect(display(25.5, "es")).toBe("25,5");
    expect(display(25.5 / 2.54, "es")).toBe("10,03937008");
  });
});

describe("percentages", () => {
  it("answers", () => {
    expect(percentOf(15, 200)).toBe(30);
    expect(whatPercent(30, 200)).toBe(15);
    expect(whatPercent(1, 0)).toBeNull();
    expect(change(80, 100)).toBe(25);
    expect(change(-50, -25)).toBe(50);
    expect(applyChange(200, -10)).toBe(180);
    expect(reverse(110, 10)).toBeCloseTo(100, 12);
  });
});

describe("passwords", () => {
  it("rejection sampling is unbiased at the boundary", () => {
    const vals = [4294967295, 7];
    expect(randomInt(10, () => new Uint32Array([vals.shift()!]))).toBe(7);
  });
  it("includes every chosen set and has the right length", () => {
    for (let i = 0; i < 50; i++) {
      const p = generate({ length: 12, sets: ["lower", "upper", "digits", "symbols"] });
      expect(p).toHaveLength(12);
      for (const s of Object.values(SETS)) expect([...p].some((c) => s.includes(c))).toBe(true);
    }
    expect(generate({ length: 30, sets: ["digits", "upper"], avoidAmbiguous: true })).not.toMatch(/[01OI]/);
    expect(() => generate({ length: 2, sets: ["lower", "upper", "digits"] })).toThrow();
    expect(() => generate({ length: 8, sets: [] })).toThrow();
  });
  it("entropy", () => {
    expect(alphabetSize({ sets: ["lower", "digits"] })).toBe(36);
    expect(entropyBits(10, 36)).toBeCloseTo(51.7, 1);
  });
});

describe("text cleaner and non-Latin scripts (QA audit)", () => {
  it("keeps Telugu words whole in snake_case and kebab-case", () => {
    expect(convertCase("తెలుగు భాష నేర్చుకోండి", "snake")).toBe("తెలుగు_భాష_నేర్చుకోండి");
    expect(convertCase("हिन्दी भाषा", "kebab")).toBe("हिन्दी-भाषा");
  });
});

