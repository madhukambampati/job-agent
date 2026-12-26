import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import * as E from "../src/engine";

const CSV = "name,city,score\nAsha,Pune,91\nBen,Leeds,78\n\"Chen, Li\",Toronto,85\nDivya,Pune,9\nAsha,Pune,91\n";

describe("CSV", () => {
  const t = () => E.readTable(CSV);
  test("sort numbers as numbers, empty last", () => {
    expect(E.sortTable(t(), "score").rows.map((r) => r[2])).toEqual(["9", "78", "85", "91", "91"]);
    expect(E.sortTable(t(), "1", { descending: true }).rows[0]![0]).toBe("Divya");
    expect(() => E.sortTable(t(), "age")).toThrow(/No column is named "age"/);
  });
  test("columns, duplicates, filter, transpose", () => {
    expect(E.writeTable(E.selectColumns(t(), "score, name", "keep"))).toMatch(/^score,name\r\n91,Asha/);
    expect(E.selectColumns(t(), "city", "remove").head).toEqual(["name", "score"]);
    expect(E.dedupeTable(t()).removed).toBe(1);
    expect(E.dedupeTable(t(), "city").table.rows).toHaveLength(3);
    expect(E.filterTable(t(), "city", "equals", "pune").rows).toHaveLength(3);
    expect(E.filterTable(t(), "score", "greater", "80").rows).toHaveLength(3);
    expect(E.transposeTable([["a", "b"], ["1", "2"], ["3"]])).toEqual([["a", "1", "3"], ["b", "2", ""]]);
  });
  test("SQL with escaping, NULLs and types", () => {
    const sql = E.tableToSql(E.readTable("id,name,note\n1,O'Neil,\n2,Ana,hi\n"), "people", { create: true });
    expect(sql).toContain('CREATE TABLE "people" (\n  "id" INTEGER,\n  "name" TEXT,\n  "note" TEXT\n);');
    expect(sql).toContain(`INSERT INTO "people" ("id", "name", "note") VALUES (1, 'O''Neil', NULL);`);
    expect(E.tableToSql(E.readTable("a\n1\n2\n"), "t", { dialect: "mysql", batch: 5 })).toBe("INSERT INTO `t` (`a`) VALUES \n  (1),\n  (2);\n");
    // QA audit: duplicate headers get unique names; leading zeros keep the column as text.
    const dup = E.tableToSql(E.readTable("id,id,code\n1,2,007\n3,4,010\n"), "t", { create: true });
    expect(dup).toContain('"id" INTEGER,\n  "id_2" INTEGER,\n  "code" TEXT');
    expect(dup).toContain(`INSERT INTO "t" ("id", "id_2", "code") VALUES (1, 2, '007');`);
    expect(E.uniqueNames(["a", "A", "", "a"])).toEqual(["a", "A_2", "column3", "a_3"]);
  });
  test("summary", () => {
    const s = E.summarizeTable(t());
    expect(s[2]).toMatchObject({ name: "score", type: "Number", min: "9", max: "91", unique: 4 });
    expect(s[0]!.type).toBe("Text");
  });
  test("Markdown and HTML tables", () => {
    expect(E.markdownTableToRows("| a | b \\| c |\n|---|:-:|\n| 1 | 2 |")).toEqual([["a", "b | c"], ["1", "2"]]);
    expect(E.htmlTables("<table><tr><th>A</th><td>B &amp; C</td></tr><tr><td><b>1</b></td><td>2</td></tr></table>")[0]).toEqual([["A", "B & C"], ["1", "2"]]);
    // QA audit: <br> and block elements separate the lines of a cell.
    expect(E.htmlTables("<table><tr><td>12 High St<br>Leeds<br/>LS1</td><td><p>One</p><p>Two</p></td></tr></table>")[0]).toEqual([["12 High St\nLeeds\nLS1", "One\nTwo"]]);
  });
});

describe("JSON", () => {
  test("flatten and unflatten round trip", () => {
    const v = { a: { b: 1, c: [true, { d: null }] }, e: {} };
    const f = E.flattenJson(v);
    expect(f).toEqual({ "a.b": 1, "a.c.0": true, "a.c.1.d": null, e: {} });
    expect(E.unflattenJson(f)).toEqual(v);
  });
  test("query", () => {
    const v = { store: { books: [{ title: "A", "x y": 1 }, { title: "B" }] } };
    expect(E.jsonQuery(v, "store.books[*].title")).toEqual(["A", "B"]);
    expect(E.jsonQuery(v, '$.store.books[0]["x y"]')).toEqual([1]);
    expect(E.jsonQuery(v, "store.missing")).toEqual([]);
  });
  test("JSON Lines", () => {
    expect(E.jsonToNdjson([{ a: 1 }, 2])).toBe('{"a":1}\n2\n');
    expect(E.ndjsonToJson('{"a":1}\n\n2')).toEqual([{ a: 1 }, 2]);
    expect(() => E.ndjsonToJson("{")).toThrow(/Line 1/);
  });
  test("schema", () => {
    expect(E.jsonSchema({ id: 1, at: "2025-01-02", list: [{ a: 1 }, { a: 2.5, b: "x" }] })).toMatchObject({
      properties: {
        id: { type: "integer" }, at: { type: "string", format: "date" },
        list: { items: { required: ["a"], properties: { a: { type: "number" } } } },
      },
    });
  });
  test("XML to JSON", () => {
    expect(E.xmlToJson('<r a="1"><b>x &amp; y</b><b>2</b><c/></r>', { types: true })).toEqual({ r: { "@a": 1, b: ["x & y", 2], c: null } });
    expect(E.xmlToJson("<r>hi<![CDATA[<raw>]]></r>")).toEqual({ r: "hi<raw>" });
    expect(() => E.xmlToJson("<a><b></a>")).toThrow();
  });
});

describe("developer", () => {
  test("SQL layout", () => {
    expect(E.formatSql("select a, b from t where x = 'a and b' and y > 1 order by a")).toBe("SELECT a, b\nFROM t\nWHERE x = 'a and b'\n  AND y > 1\nORDER BY a\n");
  });
  test("SQL functions keep their bracket, keywords don't", () => {
    expect(E.formatSql("select count(*), lower(u.name), max (x) from t where a in(1,2) and b = (select min(c) from s)")).toMatch(/^SELECT COUNT\(\*\), lower\(u\.name\), MAX\(x\)\nFROM t\nWHERE a IN \(1, 2\)\n {2}AND b = \(\s*SELECT MIN\(c\)/);
    expect(E.formatSql("insert into t (a, b) values (1, now())")).toContain("t (a, b)\nVALUES (1, now())");
  });
  test("SQL formatting only changes spacing outside quoted tokens and comments", () => {
    const values = "'Code ( A)' AS label, 'it''s ( red)  \n\n\nblue' AS \"name ( A)\" /* ( keep) */";
    expect(E.formatSql("select " + values + ";")).toBe("SELECT " + values + ";\n");
  });
  test("SQL compound operators stay together without joining separate operators", () => {
    expect(E.formatSql("select 'East'||' Coast' as region, data->>'text', 1<<3, 1 - -2;"))
      .toBe("SELECT 'East' || ' Coast' AS region, data ->> 'text', 1 << 3, 1 - - 2;\n");
  });
  test("SQL scientific notation keeps the mantissa and signed exponent intact", () => {
    const sql = "select 1e3 as amount, 2.5E-4, .75e+2, 1.e-1, sum(5e0) from t;";
    expect(E.formatSql(sql, false)).toBe(sql.replace(" from", "\nfrom") + "\n");
  });
  test("Base32 (RFC 4648 vectors)", () => {
    for (const [i, o] of [["", ""], ["f", "MY======"], ["fo", "MZXQ===="], ["foobar", "MZXW6YTBOI======"]]) {
      expect(E.base32Encode(new TextEncoder().encode(i!))).toBe(o);
      expect(new TextDecoder().decode(E.base32Decode(o!))).toBe(i);
    }
  });
  test("Unicode escapes round trip", () => {
    const s = "é👋";
    expect(E.unicodeEscape(s, "js")).toBe("\\u00E9\\uD83D\\uDC4B");
    expect(E.unicodeEscape(s, "python")).toBe("\\u00E9\\U0001F44B");
    for (const st of ["js", "es6", "python", "html"] as const) expect(E.unicodeUnescape(E.unicodeEscape(s, st))).toBe(s);
  });
  test("Punycode (RFC 3492 examples)", () => {
    expect(E.domainToAscii("münchen.de")).toBe("xn--mnchen-3ya.de");
    expect(E.domainToAscii("bücher.example")).toBe("xn--bcher-kva.example");
    expect(E.domainToUnicode("xn--mnchen-3ya.de")).toBe("münchen.de");
    expect(E.domainToUnicode(E.domainToAscii("भारत.भारत"))).toBe("भारत.भारत");
    expect(E.domainToAscii("भारत")).toBe("xn--h2brj9c");
  });
  test("subnets", () => {
    expect(E.subnet("192.168.10.77/26")).toMatchObject({ network: "192.168.10.64", broadcast: "192.168.10.127", mask: "255.255.255.192", first: "192.168.10.65", last: "192.168.10.126", hosts: 62, kind: "Private (RFC 1918)" });
    expect(E.subnet("8.8.8.8 255.255.255.255")).toMatchObject({ prefix: 32, hosts: 1, kind: "Public" });
    expect(() => E.subnet("10.0.0.1 255.0.255.0")).toThrow(/mask/);
  });
  test("semver ordering (spec example)", () => {
    const list = ["1.0.0", "1.0.0-rc.1", "1.0.0-beta.11", "1.0.0-beta.2", "1.0.0-beta", "1.0.0-alpha.beta", "1.0.0-alpha.1", "1.0.0-alpha"];
    expect(list.map(E.parseSemver).sort(E.compareSemver).map((v) => v.raw)).toEqual(["1.0.0-alpha", "1.0.0-alpha.1", "1.0.0-alpha.beta", "1.0.0-beta", "1.0.0-beta.2", "1.0.0-beta.11", "1.0.0-rc.1", "1.0.0"]);
  });
  test("query strings and .env", () => {
    expect(E.queryToJson("https://x.com/?a=1&b=2&b=3#f")).toEqual({ a: "1", b: ["2", "3"] });
    expect(E.jsonToQuery({ q: "green tea", t: ["a", "b"] })).toBe("q=green+tea&t=a&t=b");
    expect(E.parseEnv('A="x # y"\nexport B=2 # c\nC=\'s\'\n# no\nD=')).toEqual({ A: "x # y", B: "2", C: "s", D: "" });
    expect(E.toEnv({ a: "x y", b: 1 })).toBe('A="x y"\nB=1\n');
  });
  test("ULID and Nano ID", () => {
    const id = E.ulid(1469918176385, new Uint8Array(10));
    expect(id).toBe("01ARYZ6S410000000000000000");
    expect(E.ulidTime(id).getTime()).toBe(1469918176385);
    expect(E.nanoid(30, "ab")).toMatch(/^[ab]{30}$/);
  });
  test("string escaping and char codes", () => {
    expect(E.escapeString("it's", "sql")).toBe("'it''s'");
    expect(E.escapeString("it's", "shell")).toBe("'it'\\''s'");
    expect(E.escapeString("a.b*", "regex")).toBe("a\\.b\\*");
    expect(E.charCodes("A€", 16)).toBe("0041 20AC");
    expect(E.fromCharCodes("72 105 0x1F44B")).toBe("Hi👋");
  });
});

describe("text", () => {
  test("clean-up", () => {
    expect(E.removeAccents("Crème Łódź Straße")).toBe("Creme Lodz Strasse");
    expect(E.removePunctuation("It's done, isn't it?")).toBe("It's done isn't it");
    expect(E.filterLines("a1\nb2\nA3", "a").text).toBe("a1\nA3");
    expect(E.filterLines("a1\nb2", "\\d$", { regex: true, keep: false }).text).toBe("");
    expect(E.natoSpell("ab 7")).toBe("Alfa Bravo\nSeven");
    expect(E.smartQuotes('"it\'s"', true)).toBe("“it’s”");
    expect(E.smartQuotes("“it’s”", false)).toBe('"it\'s"');
    expect(E.removeInvisible("a​b c﻿")).toEqual({ text: "ab c", removed: 2, nbsp: 1 });
  });
  test("readability", () => {
    const r = E.readability("The cat sat on the mat. The dog ran to the park.");
    expect(r.sentences).toBe(2);
    expect(r.ease).toBeGreaterThan(90);
  });
  test("list compare", () => {
    expect(E.compareLists("a\nB\nc", "b\nd", "both")).toEqual(["B"]);
    expect(E.compareLists("a\nB\nc", "b\nd", "only-a")).toEqual(["a", "c"]);
    expect(E.compareLists("a\nB\nc", "b\nd", "either-not-both")).toEqual(["a", "c", "d"]);
  });
});

describe("security checks", () => {
  test("defang round trip and hash identification", () => {
    const s = "https://a.b.com/x and me@c.org";
    expect(E.defang(s)).toBe("hxxps[://]a[.]b[.]com/x and me[@]c[.]org");
    expect(E.refang(E.defang(s))).toBe(s);
    expect(E.identifyHash("d41d8cd98f00b204e9800998ecf8427e").candidates[0]).toBe("MD5");
    expect(E.identifyHash("$2b$12$" + "a".repeat(53)).candidates).toEqual(["bcrypt"]);
  });
  test("certificate", async () => {
    const pem = readFileSync(new URL("./fixtures/test-cert.pem", import.meta.url), "utf8");
    const c = await E.readCertificate(E.pemBlocks(pem)[0]!);
    expect(c.subject).toBe("C=IN, O=Example Toolkit Test, CN=test.example.com");
    expect(c.issuerMatchesSubject).toBe(true);
    expect(c.altNames).toEqual(["test.example.com", "www.test.example.com"]);
    expect(c.key).toBe("EC P-256");
    expect(c.signature).toBe("ECDSA with SHA-256");
    expect(c.notAfter.getTime() - c.notBefore.getTime()).toBe(3650 * 864e5);
    expect(() => E.pemBlocks("nope")).toThrow(/PEM/);
  });
});

describe("calculators", () => {
  test("GCD, LCM, factors", () => {
    expect(E.gcdLcm("12, 18, 30")).toMatchObject({ gcd: 6n, lcm: 180n });
    expect(E.factorize("360").factors).toEqual([[2n, 3], [3n, 2], [5n, 1]]);
    expect(E.factorize("999999000001").prime).toBe(true);
    expect(E.factorize("360").divisors).toBe(24);
  });
  test("fractions", () => {
    expect(E.fracText(E.fractionCalc("1 1/2 + 3/4 × (2/3 - 1/6)"))).toEqual({ fraction: "15/8", mixed: "1 7/8", decimal: "1.875" });
    expect(E.fracText(E.fractionCalc("0.25 - 1/2")).fraction).toBe("-1/4");
    expect(() => E.fractionCalc("1/0")).toThrow(/zero/);
  });
  test("BMR, durations, number formats", () => {
    expect(E.bmr({ sex: "male", age: 30, weightKg: 70, heightCm: 175, activity: 1.2 }).bmr).toBe(1649);
    expect(E.sumDurations("1:30\n2:45:10\n45m\n- 0:20")).toBe(4 * 3600 + 40 * 60 + 10);
    expect(E.formatDuration(5400)).toBe("1:30:00");
    const f = Object.fromEntries(E.numberFormats("12345678.9"));
    expect(f["Indian grouping (lakh, crore)"]).toBe("1,23,45,678.9");
    expect(f["International grouping"]).toBe("12,345,678.9");
    expect(f["Rounded to 3 significant figures"]).toBe("12,300,000");
  });
});
