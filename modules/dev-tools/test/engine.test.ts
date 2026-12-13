import { describe, expect, test } from "vitest";
import * as E from "../src/engine";

const bytes = (s: string) => new TextEncoder().encode(s);
const FOX = "The quick brown fox jumps over the lazy dog";

describe("encodings", () => {
  test("Base64 round trips UTF-8, URL-safe, data URLs, and explains bad input", () => {
    expect(E.base64Encode("hello")).toBe("aGVsbG8=");
    expect(E.base64Encode("నమస్తే 👋")).toBe(Buffer.from("నమస్తే 👋").toString("base64"));
    expect(E.base64Decode(E.base64Encode("నమస్తే 👋"))).toBe("నమస్తే 👋");
    expect(E.base64Encode("??>", true)).toBe("Pz8-");
    expect(E.base64Decode("Pz8-")).toBe("??>");
    expect(E.base64Decode("data:text/plain;base64,aGk=")).toBe("hi");
    expect(() => E.base64Decode("abc$")).toThrow(/isn't Base64/);
    expect(() => E.base64Decode("/w==")).toThrow(/isn't UTF-8/);
  });
  test("URL and HTML encoding", () => {
    expect(E.urlEncode("a b&c=d/é")).toBe("a%20b%26c%3Dd%2F%C3%A9");
    expect(E.urlEncode("https://x.org/a b?q=é", true)).toBe("https://x.org/a%20b?q=%C3%A9");
    expect(E.urlDecode("a+b%20c")).toBe("a b c");
    expect(() => E.urlDecode("%E0%A4")).toThrow(/valid UTF-8/);
    expect(E.htmlEncode(`<a href="x">Tom's & co</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;Tom&#39;s &amp; co&lt;/a&gt;");
    expect(E.htmlEncode("é", true)).toBe("&#233;");
    expect(E.htmlDecode("&lt;b&gt; &amp;amp; &#x1F44B; &copy; &bogus;")).toBe("<b> &amp; 👋 © &bogus;");
  });
  test("JWT decoding reads claims and times but says nothing about the signature", () => {
    const enc = (o: unknown) => E.base64Encode(JSON.stringify(o), true);
    const t = `${enc({ alg: "HS256", typ: "JWT" })}.${enc({ sub: "123", exp: 1700000000, iat: 1690000000 })}.sig`;
    const d = E.decodeJwt(`Bearer ${t}`, 1800000000000);
    expect(d.header.alg).toBe("HS256");
    expect(d.payload).toEqual({ sub: "123", exp: 1700000000, iat: 1690000000 });
    expect(d.expired).toBe(true);
    expect(d.times.map((x) => x.claim)).toEqual(["iat", "exp"]);
    expect(() => E.decodeJwt("a.b")).toThrow(/three parts/);
    expect(() => E.decodeJwt("a.b.c.d.e")).toThrow(/encrypted/);
  });
});

describe("JSON", () => {
  test("format, sort, minify", () => {
    expect(E.formatJson('{"b":1,"a":[1,2]}', 2, true)).toBe('{\n  "a": [\n    1,\n    2\n  ],\n  "b": 1\n}');
    expect(E.minifyJson('{ "a" : [ 1 , 2 ] }')).toBe('{"a":[1,2]}');
  });
  test("errors have a line and column", () => {
    try { E.parseJson('{\n  "a": 1,\n}'); throw new Error("no error"); } catch (e) {
      expect(e).toBeInstanceOf(E.JsonError);
      expect((e as E.JsonError).line).toBe(3);
      expect((e as Error).message).toMatch(/line 3.*comma before/s);
    }
    expect(() => E.parseJson("{'a': 1}")).toThrow(/double quotes/);
  });
  test("YAML quotes anything that could be misread", () => {
    expect(E.jsonToYaml('{"name":"Ann","on":"yes","n":"007","list":[1,{"x":true,"y":null}],"empty":[],"text":"a: b"}')).toBe(
      'name: Ann\n"on": "yes"\n"n": "007"\nlist:\n- 1\n- x: true\n  "y": null\nempty: []\ntext: "a: b"\n',
    );
  });
  test("TypeScript interfaces, optional keys from arrays", () => {
    const ts = E.jsonToTypescript('{"id":1,"tags":["a"],"owner":{"name":"x"},"items":[{"a":1},{"a":2,"b":"q"}]}');
    expect(ts).toContain("export interface Root {\n  id: number;\n  tags: string[];\n  owner: Owner;\n  items: Item[];\n}");
    expect(ts).toContain("export interface Item {\n  a: number;\n  b?: string;\n}");
  });
});

describe("CSV", () => {
  const csv = 'name,age,note\r\nAnn,31,"likes ""tea"", cake"\r\nBo,,"two\nlines"\r\n';
  test("parses quotes, escaped quotes and line breaks", () => {
    expect(E.parseCsv(csv)).toEqual([["name", "age", "note"], ["Ann", "31", 'likes "tea", cake'], ["Bo", "", "two\nlines"]]);
    expect(() => E.parseCsv('a,"b')).toThrow(/never closed/);
  });
  test("detects delimiters", () => {
    expect(E.detectDelimiter("a;b;c\n1;2;3")).toBe(";");
    expect(E.detectDelimiter("a\tb\n1\t2")).toBe("\t");
  });
  test("CSV to JSON with types, and back with dotted columns and formula guard", () => {
    expect(E.csvToJson(csv, { types: true })).toEqual([{ name: "Ann", age: 31, note: 'likes "tea", cake' }, { name: "Bo", age: null, note: "two\nlines" }]);
    expect(E.csvToJson("a,a\n1,2")).toEqual([{ a: "1", a_2: "2" }]);
    expect(E.jsonToCsv([{ a: 1, p: { x: "=SUM(A1)" } }, { b: [1, 2] }])).toBe('a,p.x,b\r\n1,\'=SUM(A1),\r\n,,"[1,2]"\r\n');
  });
  test("tables", () => {
    expect(E.csvToMarkdown("a,b\n1,x|y")).toBe("| a | b |\n| --- | --- |\n| 1 | x\\|y |\n");
    expect(E.csvToHtml("a\n<b>")).toContain("<td>&lt;b&gt;</td>");
    expect(E.convertDelimiter("a,b\n1,2", "auto", ";")).toBe("a;b\r\n1;2\r\n");
    // QA audit: formulas are neutralised by default; plain numbers (negative too) are not.
    expect(E.convertDelimiter("a,b\n=SUM(A1),-5\n@x,+1.5", "auto", ";")).toBe("a;b\r\n'=SUM(A1);-5\r\n'@x;+1.5\r\n");
    expect(E.convertDelimiter("a\n=1+1", "auto", ";", false)).toBe("a\r\n=1+1\r\n");
    expect(E.csvField("-HYPERLINK(1)", ",", true)).toBe("'-HYPERLINK(1)");
  });
});

describe("text", () => {
  test("case conversion", () => {
    expect(E.convertCase("hello world-wide webApp", "camel")).toBe("helloWorldWideWebApp");
    expect(E.convertCase("XMLHttpRequest id", "snake")).toBe("xml_http_request_id");
    expect(E.convertCase("the lord of the rings", "title")).toBe("The Lord of the Rings");
    expect(E.convertCase("HELLO. how ARE you? fine", "sentence")).toBe("Hello. How are you? Fine");
    expect(E.convertCase("first name\nlast name", "constant")).toBe("FIRST_NAME\nLAST_NAME");
  });
  test("slugs", () => {
    expect(E.slugify("Crème Brûlée & Café — Ünïcode!")).toBe("creme-brulee-and-cafe-unicode");
    expect(E.slugify("Hello World", "_")).toBe("hello_world");
  });
  test("sorting and duplicates", () => {
    expect(E.sortLines("b10\nb2\nA1", { by: "natural" })).toBe("A1\nb2\nb10");
    expect(E.sortLines("b\na\nB", { by: "alpha", unique: true, descending: true })).toBe("b\na");
    expect(E.sortLines("x 3\ny 20\nz 1", { by: "numeric" })).toBe("z 1\nx 3\ny 20");
    const seq = [0.9, 0.1, 0.5];
    expect(E.sortLines("a\nb\nc", { by: "random", random: () => seq.shift()! }).split("\n").sort()).toEqual(["a", "b", "c"]);
    expect(E.removeDuplicateLines("a\nb\na \nA\n\n", { removeEmpty: true })).toEqual({ text: "a\nb\nA", removed: 3 });
  });
  test("find and replace", () => {
    expect(E.findReplace("cat category Cat", "cat", "dog", { wholeWord: true })).toEqual({ text: "dog category dog", count: 2 });
    expect(E.findReplace("2026-12-06", "(\\d+)-(\\d+)-(?<d>\\d+)", "$<d>/$2/$1", { regex: true })).toEqual({ text: "06/12/2026", count: 1 });
    expect(E.findReplace("a.b", ".", "!")).toEqual({ text: "a!b", count: 1 });
    expect(() => E.findReplace("x", "(", "", { regex: true })).toThrow(/valid regular/);
  });
  test("reverse, line numbers, characters, lorem", () => {
    expect(E.reverseText("ab👍🏽c", "characters")).toBe("c👍🏽ba");
    expect(E.reverseText("one two  three", "words")).toBe("three  two one");
    expect(E.addLineNumbers("a\nb", { start: 9, pad: true })).toBe(" 9. a\n10. b");
    expect(E.removeLineNumbers("1. a\n 2) b")).toBe("a\nb");
    const info = E.inspectChars("A​€");
    expect(info.map((c) => c.codePoint)).toEqual(["U+0041", "U+200B", "U+20AC"]);
    expect(info[1]!.category).toBe("Invisible format character");
    expect(info[2]!.utf8).toBe("E2 82 AC");
    expect(E.lorem(5, "words")).toBe("Lorem ipsum dolor sit amet.");
    expect(E.lorem(3, "paragraphs").split("\n\n")).toHaveLength(3);
  });
});

describe("numbers and colours", () => {
  test("bases, exactly", () => {
    expect(E.convertBase("ff", 16, 2)).toBe("11111111");
    expect(E.convertBase("0x1fffffffffffff1", 16, 10)).toBe("144115188075855857");
    expect(E.convertBase("-42", 10, 16)).toBe("-2a");
    expect(() => E.convertBase("12", 2, 10)).toThrow(/isn't a digit in base 2/);
  });
  test("Roman numerals and words", () => {
    expect(E.toRoman(1994)).toBe("MCMXCIV");
    expect(E.fromRoman("mmxxvi")).toBe(2026);
    expect(() => E.fromRoman("IIII")).toThrow(/written IV/);
    expect(E.numberToWords("1234567")).toBe("one million two hundred and thirty-four thousand five hundred and sixty-seven");
    expect(E.numberToWords("1234567", "indian")).toBe("twelve lakh thirty-four thousand five hundred and sixty-seven");
    expect(E.numberToWords("-10.05")).toBe("minus ten point zero five");
  });
  test("timestamps", () => {
    const r = E.convertTimestamp("1700000000", 1700000060000);
    expect(r.iso).toBe("2023-11-14T22:13:20.000Z");
    expect(r.relative).toBe("1 minute ago");
    expect(E.convertTimestamp("1700000000000").seconds).toBe(1700000000);
    expect(E.convertTimestamp("2026-12-06T00:00:00Z").seconds).toBe(1796515200);
    expect(() => E.convertTimestamp("next tuesday-ish")).toThrow(/Unix timestamp/);
  });
  test("colours and contrast", () => {
    expect(E.parseColor("#1e90ff")).toEqual({ r: 30, g: 144, b: 255, a: 1 });
    expect(E.parseColor("rgb(30 144 255 / 50%)").a).toBe(0.5);
    expect(E.toHex(E.parseColor("hsl(210, 100%, 56%)"))).toBe("#1f8fff");
    expect(E.rgbToHsl(E.parseColor("#ff0000"))).toEqual({ h: 0, s: 100, l: 50 });
    expect(E.contrastRatio(E.parseColor("#000"), E.parseColor("#fff"))).toBe(21);
    expect(() => E.parseColor("bluish")).toThrow(/Type a colour/);
  });
});

describe("crypto", () => {
  test("hashes match published test vectors", async () => {
    expect(E.md5(bytes(""))).toBe("d41d8cd98f00b204e9800998ecf8427e");
    expect(E.md5(bytes(FOX))).toBe("9e107d9d372bb6826bd81d3542a419d6");
    expect(E.md5(bytes("a".repeat(1000)))).toBe("cabe45dcc9ae5b66ba86600cca6b8ba8");
    expect(await E.hash("SHA-256", bytes("abc"))).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(await E.hash("SHA-1", bytes(FOX))).toBe("2fd4e1c67a2d28fced849ee1bb76e7391b93eb12");
  });
  test("HMAC", async () => {
    expect(E.toHexString(await E.hmac("SHA-256", bytes("key"), bytes(FOX)))).toBe("f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8");
    await expect(E.hmac("SHA-256", new Uint8Array(), bytes("x"))).rejects.toThrow(/secret key/);
  });
  test("tokens and UUIDs", () => {
    expect(E.randomToken(32, "hex")).toMatch(/^[0-9a-f]{32}$/);
    expect(E.tokenBits(32, "hex")).toBe(128);
    const v7 = E.uuidV7(1700000000000);
    expect(E.uuidInfo(v7)).toEqual({ version: 7, variant: "RFC 9562", time: new Date(1700000000000) });
    expect(E.uuidInfo(E.uuidV4()).version).toBe(4);
  });
  test("password strength", () => {
    expect(E.passwordStrength("Passw0rd2024").score).toBeLessThanOrEqual(1);
    expect(E.passwordStrength("Passw0rd2024").warnings.join(" ")).toMatch(/common.*year/s);
    expect(E.passwordStrength("qwerty123").label).toMatch(/weak/i);
    expect(E.passwordStrength("correct horse battery staple violet").score).toBe(4);
  });
});

describe("XML", () => {
  test("formats and checks nesting", () => {
    expect(E.formatXml('<?xml version="1.0"?><a x="1"><b>hi</b><c/><d></d><!-- n --></a>')).toBe('<?xml version="1.0"?>\n<a x="1">\n  <b>hi</b>\n  <c/>\n  <d></d>\n  <!-- n -->\n</a>\n');
    expect(() => E.formatXml("<a><b></a>")).toThrow(/closes <b>/);
    expect(() => E.formatXml("<a/><b/>")).toThrow(/one root/);
    expect(E.minifyXml("<a>\n  <b>x</b>\n</a>")).toBe("<a><b>x</b></a>");
  });
});

describe("QA audit: text tools and non-Latin scripts", () => {
  test("keeps Hindi and Telugu words whole in slugs, case conversion and word counts", () => {
    expect(E.slugify("नमस्ते दुनिया")).toBe("नमस्ते-दुनिया");
    expect(E.slugify("Café & తెలుగు భాష")).toBe("cafe-and-తెలుగు-భాష");
    expect(E.convertCase("తెలుగు భాష నేర్చుకోండి", "snake")).toBe("తెలుగు_భాష_నేర్చుకోండి");
    expect(E.words("हिन्दी भाषा")).toEqual(["हिन्दी", "भाषा"]);
  });

  test("doesn't number the empty line after a final line break", () => {
    expect(E.addLineNumbers("a\nb\n")).toBe("1. a\n2. b\n");
    expect(E.addLineNumbers("a\n\nb")).toBe("1. a\n2. \n3. b");
  });
});


test("CSV preserves colliding headers, overflow, empty records, multiline text and precise values", () => {
  expect(E.csvToJson('a,a,a_2\n1,2,3,4')).toEqual([{ a:"1", a_3:"2", a_2:"3", column4:"4" }]);
  expect(E.csvToJson('x\n""\n"01"')).toEqual([{x:""},{x:"01"}]);
  expect(E.csvToJson('x,y\r\n"one\ntwo",10.1234567890123456789\nshort', { types:true })).toEqual([{x:"one\ntwo",y:"10.1234567890123456789"},{x:"short",y:null}]);
  expect(E.csvToJson('a,b\n1,2,3', { header:false })).toEqual([["a","b"],["1","2","3"]]);
  expect(() => E.csvToJson('name\n"abc"x')).toThrow(/quoting/);
  expect(() => E.csvToJson("head\n\0")).toThrow(/UTF-8/);
  expect(() => E.csvToJson("వ".repeat(1_666_667))).toThrow(/5 MB/);
  expect(() => E.csvToJson("a\n".repeat(100_000)+"z", { header:false })).toThrow(/100,000/);
  expect(() => E.csvToJson("x".repeat(5_000_001))).toThrow(/5 MB/);
  expect(() => E.csvToJson("x".repeat(3000)+"\n"+"A\n".repeat(5000))).toThrow(/too large/);
});
