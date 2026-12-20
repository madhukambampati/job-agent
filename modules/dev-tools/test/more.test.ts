import { describe, expect, test } from "vitest";
import * as E from "../src/engine";

describe("escapes and encodings", () => {
  test("JSON escape round-trips", () => {
    const t = 'a "q"\n\tb\\c é 👋';
    expect(E.jsonUnescape(E.jsonEscape(t))).toBe(t);
    expect(E.jsonEscape('"\n')).toBe('\\"\\n');
    expect(() => E.jsonUnescape("bad \\x")).toThrow(/escape/);
  });
  test("hex and binary", () => {
    expect(E.textToHex("Hi")).toBe("48 69");
    expect(E.hexToText("0x48 0x69 f0 9f 91 8b")).toBe("Hi👋");
    expect(() => E.hexToText("486")).toThrow(/pairs/);
    expect(E.textToBinary("A")).toBe("01000001");
    expect(E.binaryToText("0100100001101001")).toBe("Hi");
  });
  test("Morse both ways", () => {
    expect(E.toMorse("SOS help").text).toBe("... --- ... / .... . .-.. .--.");
    expect(E.fromMorse("... --- ... / .... . .-.. .--.")).toBe("SOS HELP");
    expect(E.toMorse("a€").skipped).toEqual(["€"]);
    expect(() => E.fromMorse("......")).toThrow();
  });
  test("Caesar and ROT13", () => {
    expect(E.caesar("Hello, World!", 13)).toBe("Uryyb, Jbeyq!");
    expect(E.caesar(E.caesar("Zebra xyz", 3), -3)).toBe("Zebra xyz");
    expect(E.caesar("abc", 29)).toBe("def");
  });
});

describe("cron", () => {
  const from = new Date(2026, 11, 7, 8, 0); // Monday 7 Dec 2026, 08:00 local
  test("weekday mornings", () => {
    const r = E.explainCron("30 9 * * 1-5", from);
    expect(r.description).toBe("At 09:30, on Monday, Tuesday, Wednesday, Thursday and Friday.");
    expect(r.next.map((d) => [d.getDate(), d.getHours(), d.getMinutes()])).toEqual([[7, 9, 30], [8, 9, 30], [9, 9, 30], [10, 9, 30], [11, 9, 30]]);
  });
  test("steps, macros and months", () => {
    expect(E.explainCron("*/15 * * * *", from).next[0]!.getMinutes()).toBe(15);
    expect(E.explainCron("@monthly", from).next[0]!.getDate()).toBe(1);
    expect(E.explainCron("0 0 1 JAN *", from).description).toMatch(/in January/);
    expect(E.explainCron("0 12 * * SUN", from).next[0]!.getDay()).toBe(0);
  });
  test("day of month OR day of week (cron rule)", () => {
    const r = E.explainCron("0 0 13 * 5", new Date(2026, 0, 1));
    expect(r.next.every((d) => d.getDate() === 13 || d.getDay() === 5)).toBe(true);
  });
  test("errors", () => {
    expect(() => E.explainCron("0 0 * *")).toThrow(/5 fields/);
    expect(() => E.explainCron("0 0 0 * * *")).toThrow(/6 fields/);
    expect(() => E.explainCron("61 * * * *")).toThrow(/outside/);
  });
});

test("chmod", () => {
  expect(E.chmod("755").symbolic).toBe("rwxr-xr-x");
  expect(E.chmod("-rw-r--r--").octal).toBe("644");
  expect(E.chmod("0640").table[1]).toEqual(["Group", "Yes", "No", "No"]);
  expect(() => E.chmod("999")).toThrow();
});

describe("CSS and HTML", () => {
  test("minify keeps strings and needed spaces", () => {
    expect(E.minifyCss('/* c */ a  > b { margin : 0 auto ; content: "a  b" ; }')).toBe('a>b{margin:0 auto;content:"a  b"}');
    expect(E.minifyCss("@media (max-width: 600px) { .x { color: red } }")).toBe("@media (max-width:600px){.x{color:red}}");
    expect(() => E.minifyCss("/* open")).toThrow(/never closed/);
  });
  test("format", () => {
    expect(E.formatCss("a{color:red;margin:0}")).toBe("a {\n  color: red;\n  margin: 0;\n}\n");
  });
  test("strip HTML", () => {
    expect(E.stripHtml("<p>A &amp; B</p><script>x()</script><p>C&#x20AC;</p>")).toBe("A & B\nC€");
  });
});

describe("text", () => {
  test("word frequency", () => {
    expect(E.wordFrequency("The cat and the hat. The CAT!", { skipCommon: true })).toEqual([["cat", 2], ["hat", 1]]);
  });
  test("line breaks, join, split, wrap", () => {
    expect(E.removeLineBreaks("a\nb\n\nc\nd", "paragraphs")).toBe("a b\n\nc d");
    expect(E.joinLines("a\n\nb\n", ", ")).toBe("a, b");
    expect(E.splitText("a, b,,c", ",")).toBe("a\nb\nc");
    expect(E.wrapText("one two three four", 9)).toBe("one two\nthree\nfour");
    expect(E.prefixSuffix("a\n\nb", "'", "',")).toBe("'a',\n\n'b',");
  });
  test("extract", () => {
    const t = "Mail a@b.co or A@b.co, see https://x.org/p?q=1. Tag #one @two_three, call +1 (416) 555-0199.";
    expect(E.extract(t, "emails")).toEqual(["a@b.co", "A@b.co"]);
    expect(E.extract(t, "urls")).toEqual(["https://x.org/p?q=1"]);
    expect(E.extract(t, "hashtags")).toEqual(["#one"]);
    expect(E.extract(t, "mentions")).toEqual(["@two_three"]);
    expect(E.extract(t, "phones")).toEqual(["+1 (416) 555-0199"]);
  });
  test("styles", () => {
    expect(E.upsideDown("ab!")).toBe("¡qɐ");
    const f = Object.fromEntries(E.fancyText("Ah1"));
    expect(f["Bold"]).toBe("𝐀𝐡𝟏");
    expect(f["Italic"]).toBe("𝐴ℎ1");
    expect(f["Double-struck"]).toBe("𝔸𝕙𝟙");
  });
});

describe("validators", () => {
  test("IBAN", () => {
    expect(E.validateIban("GB82 WEST 1234 5698 7654 32").valid).toBe(true);
    expect(E.validateIban("GB82 WEST 1234 5698 7654 33").valid).toBe(false);
    expect(E.validateIban("DE89370400440532013000").valid).toBe(true);
    expect(E.validateIban("DE8937040044053201300").reason).toMatch(/22 characters/);
  });
  test("GSTIN", () => {
    expect(E.validateGstin("27AAPFU0939F1ZV")).toMatchObject({ valid: true, state: "27", pan: "AAPFU0939F" });
    expect(E.validateGstin("27AAPFU0939F1ZA").valid).toBe(false);
  });
  test("ISBN", () => {
    expect(E.validateIsbn("978-0-306-40615-7")).toMatchObject({ valid: true, isbn10: "0306406152" });
    expect(E.validateIsbn("0-306-40615-2")).toMatchObject({ valid: true, isbn13: "9780306406157" });
    expect(E.validateIsbn("080442957X").valid).toBe(true);
    expect(E.validateIsbn("9780306406158").valid).toBe(false);
  });
});

describe("calculators", () => {
  test("BMI uses the entered measurements and accepts the inclusive limits", () => {
    expect(E.bmi(70, 170).bmi).toBe(24.2);
    expect(E.bmi(65.5, 165.5).bmi).toBe(23.9);
    expect(E.bmi(1, 30).bmi).toBe(11.1);
    expect(E.bmi(500, 260).bmi).toBe(74);
  });
  test("BMI rejects invalid measurements instead of returning a number and category", () => {
    for (const height of [0, -5, 29.9, 260.1, NaN, Infinity]) {
      expect(() => E.bmi(70, height)).toThrow(/height between 30 and 260 cm/);
    }
    for (const weight of [0, -5, 0.9, 500.1, NaN, Infinity]) {
      expect(() => E.bmi(weight, 170)).toThrow(/weight between 1 and 500 kg/);
    }
  });
  test("BMI and tax", () => {
    expect(E.bmi(70, 175)).toEqual({ bmi: 22.9, category: "Healthy weight" });
    const r = E.taxAmount(1180, 18, "remove");
    expect(r.net).toBeCloseTo(1000);
    expect(E.taxAmount(1000, 18, "add").gross).toBe(1180);
  });
  test("statistics", () => {
    const r = E.stats("2 4 4 4 5 5 7 9");
    expect(r).toMatchObject({ count: 8, mean: 5, median: 4.5, modes: [4], sd: 2, range: 7 });
  });
  test("aspect ratio and data size", () => {
    expect(E.aspectRatio(1920, 1080).ratio).toBe("16:9");
    const d = E.dataSize(1, "TB");
    expect(d.binary[3]![1]).toBe("931.322575");
    expect(E.dataSize(1, "KiB").decimal[0]![1]).toBe("1024");
  });
  test("time zones with daylight saving", () => {
    const d = E.zonedTime("2026-12-06 09:00", "Asia/Kolkata");
    expect(d.toISOString()).toBe("2026-12-06T03:30:00.000Z");
    expect(E.zoneOffset("America/Toronto", d)).toBe(-300);
    expect(E.zoneOffset("America/Toronto", new Date("2026-07-01T12:00:00Z"))).toBe(-240);
    expect(E.zonedTime("2026-07-01 08:00", "America/Toronto").toISOString()).toBe("2026-07-01T12:00:00.000Z");
    expect(E.formatInZone(d, "UTC")).toMatch(/03:30.*UTC\+00:00/);
  });
  test("references", () => {
    expect(E.httpStatus("404")[0]).toEqual(["404", "Not Found", "The server could not find the requested resource or is unwilling to disclose it."]);
    expect(E.httpStatus("5xx").every(([c]) => c.startsWith("5"))).toBe(true);
    expect(E.mimeLookup(".docx")[0]![1]).toMatch(/wordprocessingml/);
    expect(E.jsonToXml({ a: [1, 2], "b c": null })).toBe('<?xml version="1.0" encoding="UTF-8"?>\n<root>\n  <a>1</a>\n  <a>2</a>\n  <b_c/>\n</root>\n');
  });
});
