import { expect, test } from "vitest";
import * as E from "../src/engine";
import { checksumNote } from "../src/local-operations";
import { SPECS, type Values } from "../src/specs";

function run(id: string, text: string, values: Values = {}) {
  const spec = SPECS[id]!;
  const opts = Object.fromEntries((spec.options ?? []).map(o => [o.key, o.default]));
  return spec.run({ text }, { ...opts, ...values });
}

test("both CSV exports guard leading whitespace and retain the original field, including headers", async () => {
  const entries = [" =1+1", "  +1+1", " -1+1", "\t=1+1", "\n=1+1", "\u00a0@text", "\u200b＝1", "＠text", "   @a, b"];
  for (const value of entries) {
    const json = await run("json-to-csv", JSON.stringify([{ [value]: value }]));
    const csv = await run("csv-delimiter-converter", E.writeCsv([[value, value]], ";"), { from: ";" });
    expect(E.parseCsv(json.text!)).toEqual([["'" + value], ["'" + value]]);
    expect(E.parseCsv(csv.text!)).toEqual([["'" + value, "'" + value]]);
    expect(E.parseCsv(E.writeCsv([[value]], ",", false))).toEqual([[value]]);
  }
  expect(E.csvField("-12.5", ",", true)).toBe("-12.5");
});

test("XML text boundaries, inline tags, CDATA and xml:space are preserved in either mode", () => {
  for (const xml of [
    "<p>Hello <b>world</b>!</p>",
    "<p><b>one</b> <i>two</i></p>",
    "<p><b><i>world</i></b>!</p>",
    "<p>\nHello  <b>world</b>!\n</p>",
    "<a> leading and trailing  </a>",
    "<p><![CDATA[ a ]]><b/>  </p>",
    '<p xml:space="preserve">\n  <b/>\n</p>',
  ]) {
    expect(E.formatXml(xml)).toBe(xml + "\n");
    expect(E.minifyXml(xml)).toBe(xml);
    expect(E.formatXml("<doc>" + xml + "</doc>")).toBe("<doc>\n  " + xml + "\n</doc>\n");
  }
  expect(() => E.formatXml("<p>Hello <b></p>")).toThrow(/closes/);
});

test("JSON to XML stops on sibling name collisions and still supports repeated array elements", () => {
  expect(() => E.jsonToXml({ "a b": 1, a_b: 2 })).toThrow(/a_b/);
  expect(() => E.jsonToXml({ a: { "1x": 1, _1x: 2 } })).toThrow(/Rename/);
  expect(E.jsonToXml({ values: [1, 2] })).toContain("<values>1</values>\n  <values>2</values>");
});

test("adding a prefix or suffix doesn't hide a repeated pattern", () => {
  for (const value of ["Aa1!Aa1!Aa1!Aa1!x", "xAa1!Aa1!Aa1!Aa1!", "xAa1!Aa1!Aa1!Aa1!y"]) {
    const rating = E.passwordStrength(value);
    expect(rating.score).toBeLessThanOrEqual(1);
    expect(rating.warnings.join(" ")).toContain("pattern repeats");
    expect(rating.crackTime).not.toContain("millions");
  }
});

test("Base32 rejects misplaced, incomplete or noncanonical padding", () => {
  for (const text of ["M=Y","M","MY=","MY=======","MZX","MZXW6Y","MZ","========","ß"]) {
    expect(() => E.base32Decode(text)).toThrow(/Base32/);
  }
  for (const text of ["my","MY======","MY"]) expect(E.base32Decode(text)).toEqual(new Uint8Array([102]));
});

test("plain text preserves block boundaries, blank items and comma punctuation", async () => {
  expect(E.stripHtml("<h1>Notice</h1><p>Offices</p><ul><li>Apply</li><li>Call</li></ul>", false)).toBe("Notice Offices Apply Call");
  expect(E.stripHtml("<p>Hel<b>lo</b>!</p>", false)).toBe("Hello!");
  expect((await run("split-text", "one; two;;three", { sep: ";" })).text).toBe("one\ntwo\n\nthree");
  expect((await run("split-text", "a,,b", { keepEmpty: false })).text).toBe("a\nb");
  expect((await run("text-repeater", "test ", { times: 2, sep: ", " })).text).toBe("test, test");
  expect(() => run("random-line-picker", "a\nb", { count: 3 })).toThrow(/Only 2/);
});

test("direction-aware labels, examples, download names, Unicode and IP output", async () => {
  const yaml = SPECS["yaml-to-json"]!, reverse = { mode: "from" };
  expect(yaml.inputLabelFor?.(reverse)).toBe("JSON");
  const sample = typeof yaml.sample === "function" ? yaml.sample(reverse) : yaml.sample!;
  expect((await yaml.run({ text: sample }, reverse)).text).toContain("name: Asha");
  expect(SPECS["html-entities"]!.file?.({ mode: "decode" })).toBe("unescaped.txt");
  expect((await run("unicode-inspector", "A\u200BB")).note).toContain("3 graphemes");
  for (const address of ["192.0.2.123/24", "198.51.100.2/30", "203.0.113.1/32"]) expect(E.subnet(address).kind).toContain("Documentation");
  expect(E.subnet("192.0.2.2/31")).toMatchObject({ first: "192.0.2.2", last: "192.0.2.3", hosts: 2, broadcast: null });
  expect(E.subnet("192.0.2.123/32").broadcast).toBeNull();
});

test("checksums compare complete digests without asserting provenance", () => {
  const digest = "a".repeat(64), rows: [string, string][] = [["SHA-256", digest]];
  expect(checksumNote(rows, "abc")).toContain("complete checksum");
  expect(checksumNote(rows, "SHA-256: " + digest)).toContain("trusted source");
  expect(checksumNote(rows, "SHA-256: " + digest)).not.toContain("the one published");
});
