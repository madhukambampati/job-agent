import { describe, expect, it } from "vitest";
import * as M from "../src/engine/money2";
import * as E from "../src/engine/more3";
import { SPECS, type Values } from "../src/specs";

describe("savings", () => {
  it("fixed deposit: 1 lakh at 7% for 5 years, quarterly", () => {
    const r = M.fixedDeposit(100000, 7, 5, 4);
    expect(r.maturity).toBeCloseTo(100000 * 1.0175 ** 20, 6);
    expect(M.cash(r.maturity)).toBe("1,41,477.82");
    expect(M.fixedDeposit(100000, 7, 5, 0).interest).toBeCloseTo(35000, 6);
    expect(() => M.fixedDeposit(1, 1, 0, 4)).toThrow();
  });
  it("recurring deposit agrees with the closed formula", () => {
    const q = 1 + 6.5 / 400, closed = 5000 * (q ** 20 - 1) / (1 - q ** (-1 / 3));
    expect(M.recurringDeposit(5000, 6.5, 60).maturity).toBeCloseTo(closed, 4);
  });
  it("PPF: 1.5 lakh a year at 7.1% for 15 years is about 40.68 lakh", () => {
    const t = M.ppf(150000, 7.1, 15, false);
    expect(t[0]).toEqual({ year: 1, deposit: 150000, interest: 10650, balance: 160650 });
    expect(Math.abs(t[14]!.balance - 4068209)).toBeLessThan(10);
    expect(M.ppf(150000, 7.1, 15, true)[14]!.balance).toBeLessThan(t[14]!.balance);
  });
  it("SIP matches the annuity-due formula and handles zero growth", () => {
    expect(M.sip(5000, 12, 10, 0, 0).value).toBeCloseTo(5000 * ((1.01 ** 120 - 1) / 0.01) * 1.01, 4);
    expect(M.sip(1000, 0, 2, 10, 500)).toMatchObject({ paid: 500 + 12000 + 13200, gain: 0 });
  });
  it("gold and land", () => {
    expect(M.goldPrice(1, "ten", 10000, 10, "percent", 3).total).toBeCloseTo(113300, 6);
    expect(M.goldPrice(10, "g", 10000, 500, "gram", 3).work).toBe(5000);
    const acre = Object.fromEntries(M.landArea(1, "acre"));
    expect(acre["Gunta (121 sq yd)"]).toBeCloseTo(40, 9);
    expect(acre["Cent (1/100 acre)"]).toBeCloseTo(100, 9);
    expect(acre["Square yard (gaj)"]).toBeCloseTo(4840, 9);
    expect(acre["Hectare"]).toBeCloseTo(0.40468564224, 9);
  });
});

describe("business and maths", () => {
  it("margin, break-even, growth and rates", () => {
    expect(M.margin(80, "price", 100)).toMatchObject({ profit: 20, margin: 20, markup: 25 });
    expect(M.margin(80, "margin", 20).price).toBeCloseTo(100);
    expect(() => M.margin(80, "margin", 100)).toThrow();
    expect(M.breakEven(50000, 200, 120, 8000)).toMatchObject({ units: 625, goalUnits: 725 });
    expect(() => M.breakEven(1, 5, 5, 0)).toThrow();
    expect(M.growth(100, 200, 10).doubling).toBeCloseTo(10, 9);
    expect(M.freelanceRate(800, 200, 20, 2, 10).hourly).toBeCloseTo(1200 / 500);
  });
  it("unit prices", () => {
    const l = M.unitPrices("Small, 95, 500 g\nBig, 340, 2 kg");
    expect(l.map(x => [x.name, Math.round(x.each * 100) / 100])).toEqual([["Big", 17], ["Small", 19]]);
    expect(() => M.unitPrices("a, 5, 1 kg\nb, 5, 1 l")).toThrow(/same kind/);
    expect(() => M.unitPrices("a, , 1 kg")).toThrow(/Line 1/);
  });
  it("quadratics", () => {
    expect(M.quadratic(1, -5, 6).roots).toEqual(["2", "3"]);
    expect(M.quadratic(1, 2, 1).roots).toEqual(["-1"]);
    expect(M.quadratic(1, 0, 4).roots).toEqual(["0 + 2i", "0 − 2i"]);
    expect(M.quadratic(0, 2, -4).roots).toEqual(["2"]);
    expect(M.quadratic(1, 0, 0).roots).toEqual(["0"]);
  });
});

describe("data and developer", () => {
  it("JSON differences", () => {
    expect(E.jsonDiff('{"a":1,"b":[1,2],"c d":null}', '{"b":[1,3],"a":1,"e":0}')).toEqual([
      { path: "$.b[1]", kind: "changed", from: "2", to: "3" }, { path: '$["c d"]', kind: "removed", from: "null", to: "" }, { path: "$.e", kind: "added", from: "", to: "0" }]);
    expect(() => E.jsonDiff("{", "{}")).toThrow(/First JSON/);
  });
  it("JSON to SQL escapes values and names", () => {
    const sql = E.jsonToSql('[{"id":1,"na\\"me":"O\'Neil"},{"id":2.5}]', "t", false);
    expect(sql).toContain('"id" DOUBLE PRECISION'); expect(sql).toContain('"na""me" TEXT'); expect(sql).toContain("'O''Neil'"); expect(sql).toContain("(2.5, NULL)");
    expect(E.jsonToSql('{"a":"x\\\\"}', "t", true)).toContain("'x\\\\'");
  });
  it("HTML to Markdown", () => {
    expect(E.htmlToMarkdown("<h1>A &amp; B</h1><p>x <b>y</b><br>z</p><script>bad()</script><ol><li>one<ul><li>in</li></ul></li><li>two</li></ol>")).toBe("# A & B\n\nx **y**  \nz\n\n1. one\n   - in\n2. two\n");
    expect(E.htmlToMarkdown("<table><tr><th>a</th><th>b</th></tr><tr><td>1|2</td><td>3</td></tr></table>")).toBe("| a | b |\n| --- | --- |\n| 1\\|2 | 3 |\n");
    expect(E.htmlToMarkdown("<pre><code>a\n  b</code></pre><blockquote><p>q</p></blockquote>")).toBe("```\na\n  b\n```\n\n> q\n");
  });
  it("cURL", () => {
    expect(E.readCurl(`curl 'https://a.example/x' \\\n -H "X-Y: 1" --data-raw '{"a":"b c"}'`)).toEqual({ url: "https://a.example/x", method: "POST", headers: [["X-Y", "1"], ["Content-Type", "application/x-www-form-urlencoded"]], body: '{"a":"b c"}' });
    expect(E.readCurl("curl -G https://a.example -d q=1 -d r=2").url).toBe("https://a.example?q=1&r=2");
    expect(E.readCurl("curl -u me:pw a.example").headers).toEqual([["Authorization", "Basic bWU6cHc="]]);
    expect(() => E.readCurl("curl -d @/etc/passwd a.example")).toThrow(/file/);
    expect(() => new Function(`return async()=>{${E.curlTo("curl -XPUT https://a.example -d 'a\"b`${1}'", "fetch")}}`)).not.toThrow();
  });
  it("links", () => {
    expect(E.cleanLinks("see https://a.example/?a=1&utm_source=x&fbclid=2#top and https://youtu.be/abc?si=zz&t=5")).toEqual({ text: "see https://a.example/?a=1#top and https://youtu.be/abc?t=5", removed: 3 });
    expect(E.cleanLinks("https://shop.example/?si=5").removed).toBe(0);
    expect(E.utmLink("example.com/a?x=1#h", { source: "mail list", medium: "" })).toBe("https://example.com/a?x=1&utm_source=mail+list#h");
  });
  it("addresses", () => {
    expect(E.rangeToCidr("192.168.1.10", "192.168.1.50")).toEqual(["192.168.1.10/31", "192.168.1.12/30", "192.168.1.16/28", "192.168.1.32/28", "192.168.1.48/31", "192.168.1.50/32"]);
    expect(E.rangeToCidr("0.0.0.0", "255.255.255.255")).toEqual(["0.0.0.0/0"]);
    expect(E.ipv6("2001:DB8:0:0:1:0:0:1/64")).toMatchObject({ short: "2001:db8::1:0:0:1", last: "2001:0db8:0000:0000:ffff:ffff:ffff:ffff", count: 2n ** 64n });
    expect(E.ipv6("::ffff:192.0.2.1").short).toBe("::ffff:c000:201");
    for (const bad of ["1::2::3", "1:2:3", "::g", "1:2:3:4:5:6:7::8", "::1/129"]) expect(() => E.ipv6(bad)).toThrow();
  });
});

describe("keys and secrets", () => {
  it("text lock opens only with the right passphrase", async () => {
    const locked = await E.lockText("నమస్తే", "correct horse");
    expect(await E.unlockText(locked, "correct horse")).toBe("నమస్తే");
    await expect(E.unlockText(locked, "wrong horse")).rejects.toThrow(/Wrong/);
    await expect(E.unlockText(locked.slice(0, -4) + "AAA=", "correct horse")).rejects.toThrow();
    await expect(E.lockText("a", "short")).rejects.toThrow(/8/);
  });
  it("JWT signature verifies", async () => {
    const [h, p, sig] = (await E.signJwt('{"sub":"1"}', "k", "256", 0)).split(".") as [string, string, string];
    const { createHmac } = await import("node:crypto");
    expect(sig).toBe(createHmac("sha256", "k").update(`${h}.${p}`).digest("base64url"));
    expect(JSON.parse(Buffer.from(p, "base64url").toString())).toEqual({ sub: "1" });
  });
  it("key pairs match", async () => {
    const { createPublicKey } = await import("node:crypto");
    for (const k of ["Ed25519", "P-256", "RSA-2048"]) {
      const [priv, pub] = (await E.keyPair(k)).split("\n\n") as [string, string];
      expect(createPublicKey(priv).export({ type: "spki", format: "pem" })).toBe(pub);
    }
  });
});

it("every new tool runs on its defaults", async () => {
  const { MORE_SPECS_3 } = await import("../src/specs-more3");
  for (const [id, spec] of Object.entries(MORE_SPECS_3)) {
    expect(SPECS[id]).toBe(spec);
    const o: Values = Object.fromEntries((spec.options ?? []).map(x => [x.key, x.default]));
    const r = await spec.run({ text: typeof spec.sample === "string" ? spec.sample : "", text2: spec.second?.sample }, o);
    expect(r.error, id).toBeUndefined();
    expect(JSON.stringify(r), id).not.toMatch(/NaN|Infinity|undefined/);
  }
});
