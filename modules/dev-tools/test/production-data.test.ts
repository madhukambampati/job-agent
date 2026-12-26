import { describe, expect, test } from "vitest";
import { cleanLinks, jsonToSql } from "../src/engine/more3";
import { SPECS } from "../src/specs";

describe("exact input values", () => {
  test("JSON to SQL refuses ambiguous input before generating statements", () => {
    for (const text of ['[{"user":"first","user":"second"}]', '{"nested":{"a":1,"\\u0061":2}}']) {
      expect(() => jsonToSql(text, "orders", false)).toThrow(/Duplicate JSON key/);
    }
    expect(() => jsonToSql('[{"id":9007199254740993}]', "orders", false)).toThrow(/lose precision/);
    expect(jsonToSql('[{"id":"9007199254740993"}]', "orders", false)).toContain("('9007199254740993')");
    expect(jsonToSql('[{"id":1},{"id":2}]', "orders", false)).toContain("(1),\n  (2)");
    expect(jsonToSql('[{"constructor":1},{"id":2}]', "orders", false)).toContain("(1, NULL),\n  (NULL, 2)");
  });

  test("quoted names are still case insensitive in SQLite and MySQL", async () => {
    const text = '[{"a":1},{"A":2}]';
    expect(() => jsonToSql(text, "orders", false)).toThrow(/SQLite.*same column/);
    expect(() => jsonToSql(text, "orders", true)).toThrow(/MySQL.*same column/);
    const pg = await SPECS["json-to-sql"]!.run({ text }, { table: "orders", d: "postgres" });
    expect(pg.text).toContain('INSERT INTO "orders" ("a", "A")');
    expect(pg.text).toContain("(1, NULL),\n  (NULL, 2)");
  });

  test("YAML keeps ordinary numeric types and rejects unsafe numbers instead of silently rounding", async () => {
    const convert = async (text: string) => (await SPECS["yaml-to-json"]!.run({ text }, { mode: "to" })).text!;
    for (const raw of ["9007199254740993", "-9223372036854775808", "0x20000000000001", "9.007199254740993e15"]) {
      await expect(convert(`nested:\n  - id: ${raw}`)).rejects.toThrow(/double quotes/);
    }
    expect(JSON.parse(await convert('id: "9007199254740993"\nqty: 19\nratio: 1.25\nnegative: -6'))).toEqual({
      id: "9007199254740993", qty: 19, ratio: 1.25, negative: -6,
    });
  });
});

test("link cleanup keeps punctuation, balanced brackets, original encoding and fragments", () => {
  expect(cleanLinks("Try https://example.invalid/path?utm_source=newsletter. Other: (https://example.invalid/a?ref=567&utm_source=x)"))
    .toEqual({ text: "Try https://example.invalid/path. Other: (https://example.invalid/a?ref=567)", removed: 2 });
  expect(cleanLinks("“https://a.example/path?utm_medium=campaign(x)”, [https://b.example/?q=one%20two&fbclid=x#ok]!").text)
    .toBe("“https://a.example/path”, [https://b.example/?q=one%20two#ok]!");
  expect(cleanLinks("See (https://a.example/wiki/A_(B)?q=x+y&gclid=z).").text).toBe("See (https://a.example/wiki/A_(B)?q=x+y).");
  expect(cleanLinks("https://a.example/#/home?gclid=keep")).toEqual({ text: "https://a.example/#/home?gclid=keep", removed: 0 });
});

test("a free option never implies a zero percentage difference for a paid item", async () => {
  const compare = async (text: string) => (await SPECS["unit-price-calculator"]!.run({ text }, {})).table!.rows.map(r => r.at(-1));
  expect(await compare("Paid, 35, 1 litre\nFree, 0, 250 ml")).toEqual(["Free", "Not applicable"]);
  expect(await compare("A, 0, 4 pcs\nB, 0, 12 pcs")).toEqual(["Free", "Free"]);
  expect(await compare("A, 5, 1 l\nB, 15, 2 l")).toEqual(["0%", "50%"]);
});

test("a small nonzero discriminant keeps the sign that determines its roots", async () => {
  const solve = async (c: number) => (await SPECS["quadratic-solver"]!.run({ text: "" }, { a: 1, b: 2, c })).rows!;
  for (const c of [1.0000001, 0.9999999, 1]) {
    const rows = await solve(c);
    expect(Number(rows.find(([key]) => key.startsWith("Discriminant"))![1])).toBeCloseTo(4 - 4 * c, 12);
    expect(rows[0]![1].includes("i")).toBe(c > 1);
  }
});
