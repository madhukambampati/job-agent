import { describe, expect, test } from "vitest";
import * as E from "../src/engine";
import { SPECS, type Values } from "../src/specs";

const defaults = (id: string): Values => Object.fromEntries((SPECS[id]!.options ?? []).map((o) => [o.key, o.default]));
describe("full QA regression report", () => {
  test("division treats contiguous fractions as operands", () => {
    expect(E.fractionCalc("1/2 / 1/3")).toEqual({ n: 3n, d: 2n });
    expect(E.fractionCalc("(1/2) / (1/3)")).toEqual({ n: 3n, d: 2n });
    expect(E.fractionCalc("1 1/2 / 3/4")).toEqual({ n: 2n, d: 1n });
    expect(() => E.fractionCalc("1/0")).toThrow(/zero/);
  });
  test("chmod preserves all special permission flags in both directions", () => {
    for (const [octal, symbolic] of [["4755", "rwsr-xr-x"], ["2640", "rw-r-S---"], ["1777", "rwxrwxrwt"], ["7000", "--S--S--T"]]) {
      expect(E.chmod(octal!).symbolic).toBe(symbolic);
      expect(E.chmod(symbolic!).octal).toBe(octal);
    }
  });
  test("NATO spelling keeps unsupported scripts intact", () => {
    for (const word of ["తెలుగు", "हिन्दी", "العربية"]) expect(E.natoSpell(word)).toBe(word);
    expect(E.natoSpell("Hi")).toContain("Hotel");
  });
  test("defanging an already defanged address is idempotent", () => {
    const text = "https://example.com/u?q=a@b.example";
    expect(E.defang(E.defang(text))).toBe(E.defang(text));
  });
  test("punycode rejects invalid labels and preserves valid international domains", () => {
    for (const text of ["xn--?.de", "xn--.de", "-bad.de", "a..de", "good.de/path"]) expect(() => E.domainToAscii(text)).toThrow();
    expect(E.domainToAscii("bücher.de")).toBe("xn--bcher-kva.de");
    expect(E.domainToUnicode("xn--bcher-kva.de")).toBe("bücher.de");
    expect(E.validateIban("తెలుగు").country).toBe("—");
  });
  test("CSV transformations protect formulas while preserving numeric cells", async () => {
    const text = "label,value\n=1+1,-12.5\n@cmd,3\n";
    for (const id of ["csv-columns", "csv-sort", "csv-filter", "csv-remove-duplicates", "csv-transpose"]) {
      const options = { ...defaults(id), columns: "1,2", op: "not-empty" };
      const out = await SPECS[id]!.run({ text }, options);
      expect(out.text, id).toContain("'=1+1");
      expect(out.text, id).toContain("'@cmd");
      expect(out.text, id).toContain("-12.5");
      expect(out.text, id).not.toContain("'-12.5");
    }
  });
  test("CSV default columns work with unrelated headers", async () => {
    for (const id of ["csv-columns", "csv-sort", "csv-filter"]) {
      const out = await SPECS[id]!.run({ text: "product,price\nBook,12\nPen,2\n" }, defaults(id));
      expect(out.error).toBeUndefined();
      expect(out.text).toBeDefined();
      expect(out.text).toContain("Book");
    }
  });
  test("JSON minify also sorts nested object keys", async () => {
    const out = await SPECS["json-formatter"]!.run({ text: '{"z":1,"a":{"y":2,"b":3}}' }, { mode: "minify", sort: true });
    expect(out.text).toBe('{"a":{"b":3,"y":2},"z":1}');
  });
  test("every direction-specific example runs in reverse mode", async () => {
    const cases = [["base64", "decode"], ["json-escape", "unescape"], ["text-to-hex", "decode"], ["text-to-binary", "decode"], ["morse-code", "decode"], ["base32", "decode"], ["query-string-converter", "to-query"], ["env-to-json", "to-env"], ["char-code-converter", "from"]];
    for (const [id, mode] of cases) {
      const spec = SPECS[id!]!;
      expect(spec, id).toBeDefined();
      const options = { ...defaults(id!), mode: mode! };
      const text = typeof spec.sample === "function" ? spec.sample(options) : spec.sample!;
      const out = await spec.run({ text }, options);
      expect(out.error, id).toBeUndefined();
      expect(out.text || out.rows?.length, id).toBeTruthy();
    }
  });
  test("blank lookups list the catalogue", async () => {
    for (const id of ["http-status-codes", "mime-type-lookup"]) {
      const spec = SPECS[id]!;
      expect(spec.allowEmpty).toBe(true);
      const out = await spec.run({ text: "" }, defaults(id));
      expect(out.table!.rows.length).toBeGreaterThan(5);
    }
  });
});
