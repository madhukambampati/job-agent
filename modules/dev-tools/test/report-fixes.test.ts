import { describe, expect, test } from "vitest";
import { unitPrices } from "../src/engine/money2";
import { readCurl } from "../src/engine/more3";
import { CSS_PAGES } from "../src/engine/css";
import { SPECS } from "../src/specs";

describe("unit price sizes written as words", () => {
  test.each([["1 litre", "100 ml"], ["2 Liters", "100 ml"], ["500 grams", "100 g"], ["1 kilogram", "100 g"], ["6 pieces", "1 piece"], ["6 pcs", "1 piece"], ["12 nos", "1 piece"], ["3 lbs", "1 oz"]])("%s", (size, per) => {
    expect(unitPrices(`A, 60, ${size}`)[0]!.per).toBe(per);
  });
  test("words and short forms give the same price", () => {
    const l = unitPrices("A, 60, 1 litre\nB, 60, 1000 ml\nC, 60, 1 l");
    expect(new Set(l.map(x => x.each))).toEqual(new Set([6]));
  });
  test("unknown words are refused", () => { expect(() => unitPrices("A, 60, 3 boxfuls")).toThrow(/Line 1/); });
});

describe("cURL options", () => {
  test("joined and valueless options don't disturb the request", () => {
    expect(readCurl(`curl -sSLX POST --compressed -k https://a.test/x -d a=1`)).toMatchObject({ url: "https://a.test/x", method: "POST", body: "a=1" });
    expect(readCurl(`curl -sH 'X-A: 1' https://a.test`).headers).toEqual([["X-A", "1"]]);
    expect(readCurl(`curl -d -sSL https://a.test`).body).toBe("-sSL");
    expect(readCurl(`curl -so out.txt https://a.test`).url).toBe("https://a.test");
  });
  test("an unknown option is named, not guessed at", () => {
    expect(() => readCurl("curl --interface eth0 https://a.test")).toThrow("--interface");
    expect(() => readCurl("curl https://a.test https://b.test")).toThrow(/more than one/);
  });
});

test("border radius stays within 100% but keeps pixels", () => {
  const p = CSS_PAGES["css-border-radius-generator"]!, set = { a: 200, b: 200, c: 200, d: 200 };
  expect(p.css({ ...set, unit: "%" })).toBe("border-radius: 100%;");
  expect(p.css({ ...set, unit: "px" })).toBe("border-radius: 200px;");
  expect(p.max!("a", { ...set, unit: "%" })).toBe(100);
});

test("a short JWT secret and a PPF deposit over the limit are pointed out", async () => {
  const jwt = async (key: string) => (await SPECS["jwt-generator"]!.run({ text: "{}" } as never, { key, b: "256", m: 0 })).note;
  expect(await jwt("test-secret")).toMatch(/weak.*32 random/);
  expect(await jwt("k".repeat(32))).not.toMatch(/weak/);
  const ppf = async (p: number) => (await SPECS["ppf-calculator"]!.run({ text: "" } as never, { p, r: 7.1, y: 15, by: "year" })).note;
  expect(await ppf(200000)).toMatch(/more than ₹1,50,000/);
  expect(await ppf(150000)).not.toMatch(/more than/);
});
