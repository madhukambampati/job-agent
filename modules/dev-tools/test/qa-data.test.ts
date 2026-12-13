import { describe, expect, test } from "vitest";
import * as E from "../src/engine";
import { SPECS } from "../src/specs";

describe("JSON conversion preserves user data", () => {
  test.each([
    '{"name.first":"old","name":{"first":"new"}}',
    '{"name":{"first":"new"},"name.first":"old"}',
  ])("warn before flattening overlapping keys in %s", (source) => {
    const item = E.parseJson(source);
    expect(() => E.flattenJson(item)).toThrow(/name\.first/);
    expect(() => E.jsonToCsv([item])).toThrow(/name\.first/);
    expect(E.flattenJson(item, "/")).toEqual({ "name.first": "old", "name/first": "new" });
  });
  test("handle empty and special field names, repeated columns, arrays and nested values", () => {
    const v = E.parseJson('{"":{"x":1},"x":2,"toString":"hello","__proto__":"data"}');
    expect(E.flattenJson(v)[".x"]).toBe(1);
    expect(E.jsonToCsv([v, { x: 3 }])).toBe(".x,x,toString,__proto__\r\n1,2,hello,data\r\n,3,,\r\n");
    expect(E.jsonToCsv([{ items: [1, 2] }])).toContain('"[1,2]"');
    expect(() => E.flattenJson({ "items.0": "A", items: ["B"] })).toThrow(/items\.0/);
  });
  test("prevent unflattening from overwriting a parent value in either order", () => {
    expect(() => E.unflattenJson({ a: 1, "a.b": 2 })).toThrow(/Conflicting/);
    expect(() => E.unflattenJson({ "a.b": 2, a: 1 })).toThrow(/Conflicting/);
    expect(() => E.unflattenJson({ "a.0": 1, "a.b": 2 })).toThrow(/Conflicting/);
  });
  test.each(["9007199254740993", "-9007199254740993", "1.2399999999999999999", "1e400", "1e-400"])("stop lossy JSON numbers (%s) before export", (number) => {
    const json = '[{"id":' + number + '}]';
    expect(() => SPECS["json-to-csv"]!.run({ text: json }, { delimiter: ",", safe: true })).toThrow(/precision/);
    expect(() => E.formatJson(json)).toThrow(/double quotes/);
    expect(() => E.minifyJson(json)).toThrow(/precision/);
    expect(() => E.ndjsonToJson("{}\n" + json)).toThrow(/Line 2.*precision/);
    expect(E.jsonToCsv(E.parseJson('[{"id":"' + number + '"}]'))).toContain(number);
  });
  test("allow exact decimals and ignore number-like strings and escaped quotes", () => {
    expect(E.parseJson('[2.50e1,0.0010,-2E+4,1e-7,9007199254740991]')).toEqual([25, 0.001, -20000, 1e-7, 9007199254740991]);
    const v = [{ id: "9007199254740993", note: '"id":1e400' }, { id: "2" }];
    expect(E.parseJson(JSON.stringify(v))).toEqual(v);
  });
  test("reject duplicate keys, including escaped spellings, within the same object", () => {
    expect(() => E.parseJson('{"x":1,"x":2}')).toThrow(/Duplicate JSON key/);
    expect(() => E.parseJson('{\n"x":1,\n"\\u0078":2}')).toThrow(/line 3, column 1/);
    expect(E.parseJson('{"x":1,"nested":{"x":2}}')).toEqual({ x: 1, nested: { x: 2 } });
  });
});

describe("statistics input and sample size", () => {
  test("keep decimal points and signs, including scientific notation", () => {
    expect(E.stats(".5, .75, .25")).toMatchObject({ count: 3, sum: 1.5, mean: 0.5, median: 0.5, sampleSd: 0.25 });
    expect(E.stats("-.5 -.75 -.25").sum).toBe(-1.5);
    expect(E.stats("1e3, +2.5e1\n-.5E+1").sum).toBe(1020);
  });
  test.each(["10, 20, 3O, 40", "1,2,wrong,4,5", "10.5, 12.5, 5.5.5, 21.5", "1,,2", "1 2 1e309"])("reject invalid values in %s", (values) => {
    expect(() => E.stats(values)).toThrow(/Check value/);
  });
  test("distinguish an undefined sample deviation from a zero population deviation", async () => {
    expect(E.stats("5")).toMatchObject({ sd: 0, sampleSd: null });
    expect(E.stats("5 5").sampleSd).toBe(0);
    const out = await SPECS["statistics-calculator"]!.run({ text: "5" }, {});
    expect(out.rows?.at(-1)?.[1]).toMatch(/at least two values/);
  });
});

describe("ratios, calendar dates and file names", () => {
  test("read each ratio operand independently as a decimal, fraction or mixed number", () => {
    expect(E.solveRatio("3", "4.5", "15")).toEqual({ simplified: "2 : 3", answer: "22.5" });
    expect(E.solveRatio("3", "3/4", "15")).toEqual({ simplified: "4 : 1", answer: "3.75" });
    expect(E.solveRatio("3", "1 1/2", "15").answer).toBe("7.5");
    expect(E.solveRatio(".5", "-.25", "8").answer).toBe("-4");
    expect(E.solveRatio("1/3", "1/2", "2/3").answer).toBe("1");
    for (const value of ["", "1//2", "1/0", "3O", "0", "1000000000001"]) expect(() => E.solveRatio("3", value, "15")).toThrow();
  });
  test.each(["2025-02-29", "2026-04-31", "2025-02-29T07:30:00Z", "2026-04-31 12:30", "2026-02-29T22:15+03:00", "2024-03-01T24:00:00Z"])("reject rollover date or time %s", (value) => {
    expect(() => E.convertTimestamp(value)).toThrow();
  });
  test("handle a valid leap day and a zone that crosses midnight", () => {
    expect(E.convertTimestamp("2024-02-29").iso).toBe("2024-02-29T00:00:00.000Z");
    expect(E.convertTimestamp("2024-02-29T23:30:00-05:00").iso).toBe("2024-03-01T04:30:00.000Z");
    expect(E.convertTimestamp("0").milliseconds).toBe(0);
  });
  test("show the actual file name and avoid printing undefined when absent", async () => {
    const input = { text: "", bytes: new TextEncoder().encode("abc") };
    const spec = SPECS["file-checksum"]!;
    expect((await spec.run({ ...input, name: "test.txt" }, {})).note).toContain("test.txt · 3 bytes");
    expect((await spec.run(input, {})).note).toContain("Selected file · 3 bytes");
  });
});
