import { createHash, X509Certificate } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterEach, expect, test, vi } from "vitest";
import { SPECS, type Values } from "../src/specs";
import * as E from "../src/engine";

const run = (key: string, opts: Values, text = "") => SPECS[key]!.run({ text }, opts);
afterEach(() => { vi.restoreAllMocks(); });

test("bad ranges and counts never start a draw or silently round", () => {
  const draw = vi.spyOn(crypto, "getRandomValues").mockImplementation(() => { throw Error("unexpected draw"); });
  for (const min of ["", "0.1", 0.2, 1e10]) {
    expect(() => run("random-number-generator", { min, max: 0, count: 1 })).toThrow(/whole numbers/);
  }
  for (const count of [0, 1.5, "", 1001]) {
    expect(() => run("random-number-generator", { min: 0, max: 1, count })).toThrow(/whole number/);
    expect(() => run("random-token-generator", { count, length: 8, alphabet: "hex" })).toThrow(/whole number/);
    expect(() => run("random-line-picker", { count }, "a\nb")).toThrow(/whole number/);
    expect(() => run("dice-roller", { count, kind: "coin" })).toThrow(/whole number/);
  }
  for (const n of [0, -1, 0.5, NaN, 2 ** 32 + 1]) expect(() => E.randomBelow(n)).toThrow(/range/);
  expect(draw).not.toHaveBeenCalled();
});

test("all generator paths reject the incomplete uint32 tail and map each admissible residue once", async () => {
  let draws: number[] = [];
  vi.spyOn(crypto, "getRandomValues").mockImplementation((a) => {
    const next = draws.shift();
    if (next === undefined || !(a instanceof Uint32Array)) throw Error("unexpected draw");
    a[0] = next;
    return a;
  });
  const max = 2 ** 32 - 1;
  for (const n of [2, 4, 6, 8, 10, 12, 20, 100, 16, 52, 62, 64]) {
    const limit = Math.floor(2 ** 32 / n) * n;
    const all = Array.from({ length: n }, (_, i) => limit - n + i);
    draws = [...(limit <= max ? [limit, max] : []), ...all];
    expect(all.map(() => E.randomBelow(n))).toEqual(all.map((_, i) => i));
    expect(draws).toHaveLength(0);
  }
  draws = [max, 0, 1, 2, 3, 4, 5];
  expect(await run("dice-roller", { count: 6, kind: "6" })).toMatchObject({ text: "1, 2, 3, 4, 5, 6", rows: [["Total", "21"]] });
  draws = [0, max];
  expect((await run("dice-roller", { count: 2, kind: "coin" })).text).toBe("Tails\nHeads");
  draws = [max, 2, 2, 1, 0];
  expect((await run("random-number-generator", { min: -1, max: 1, count: 3, unique: true, sort: true })).text).toBe("-1\n0\n1");
  const permutations = new Set<string>();
  for (const first of [0, 1, 2]) for (const second of [0, 1]) {
    draws = [max, first, second];
    permutations.add((await run("random-line-picker", { count: 3 }, "a\n\nb\nc")).text!);
  }
  expect(permutations.size).toBe(6);
  for (const [alpha, size] of [["alphanumeric",62],["hex",16],["digits",10],["base64url",64],["letters",52]] as const) {
    draws = Array.from({ length: size }, (_, i) => i);
    expect(new Set(E.randomToken(size, alpha)).size).toBe(size);
    expect(E.tokenBits(32, alpha)).toBe(Math.floor(32 * Math.log2(size)));
  }
});

test("repeated phrases, emoji and numeric runs do not earn a strong rating from raw length", () => {
  for (const value of ["12345678901234567890","7712771277127712","🙂".repeat(23),"Password".repeat(4)]) {
    expect(E.passwordStrength(value).score).toBeLessThan(3);
  }
  for (const base of ["Password", "qwertyuiop", "Passw0rd2024", "7712", "🙂", "BlueMoon"]) {
    expect(E.passwordStrength(base.repeat(4)).bits).toBe(E.passwordStrength(base).bits);
  }
  expect(E.passwordStrength("Password".repeat(4)).score).toBe(0);
  expect(E.passwordStrength("0123456789").warnings.join(" ")).toContain("run");
  expect(E.passwordStrength("a8!M3g#L9v?Q7z$Y").score).toBeGreaterThan(2);
});

test("English readability counts quoted and unfinished sentences before calculating both scores", () => {
  for (const text of ['“The cat sat.” The dog slept', "The cat sat! The dog slept.", "The cat sat... The dog slept?"]) {
    expect(E.readability(text)).toMatchObject({ words: 6, sentences: 2, syllables: 6, ease: 119.2, grade: -2.6 });
  }
  expect(() => E.readability("12345")).toThrow(/English/);
});

test("known checksum vector and every alternative check character", () => {
  const body = "27AAPFU0939F1Z";
  for (const c of "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
    expect(E.validateGstin(body + c).valid).toBe(c === "V");
  }
  expect(E.validateGstin(body.toLowerCase() + "v")).toMatchObject({ state:"27", valid:true });
  expect(E.validateGstin("27AAPFU0939F0ZV").valid).toBe(false);
  // Synthetic reference vectors computed independently with python-stdnum 2.2.
  expect(E.validateGstin("01ZZZPZ0001Q1Z5").valid).toBe(true);
  expect(E.validateGstin("37ZZZPZ1295QZZ2").valid).toBe(true);
  expect(E.validateGstin("01ZZZPZ0001Q1Z6").reason).toMatch(/all 15/);
  expect(E.validateGstin("01ZZZPZ0001Q1Zß").reason).toMatch(/English/);
});

test("candidate labels agree with independent Node digests and malformed Base64 is rejected", () => {
  for (const [alg, label] of [["md5","MD5"],["sha1","SHA-1"],["sha224","SHA-224"],["sha256","SHA-256"],["sha384","SHA-384"],["sha512","SHA-512"]] as const) {
    const digest = createHash(alg).update("Toolkit sample").digest();
    expect(E.identifyHash(digest.toString("hex")).candidates).toContain(label);
    if (alg !== "sha224") expect(E.identifyHash(digest.toString("base64")).candidates).toContain(label + " (Base64)");
  }
  expect(E.identifyHash("z".repeat(43) + "====").candidates).toEqual([]);
  expect(E.identifyHash("a".repeat(64)).candidates.length).toBeGreaterThan(1);
});

test("X.509 fields agree with Node's OpenSSL parser and damaged DER is rejected", async () => {
  const pem = readFileSync(new URL("./fixtures/test-cert.pem", import.meta.url), "utf8");
  const reference = new X509Certificate(pem);
  const [data] = E.pemBlocks(pem);
  const c = await E.readCertificate(data!);
  expect(c.sha256).toBe(reference.fingerprint256);
  expect(c.serial.replaceAll(":", "")).toBe(reference.serialNumber);
  expect(c.notBefore.getTime()).toBe(Date.parse(reference.validFrom));
  expect(c.notAfter.getTime()).toBe(Date.parse(reference.validTo));
  expect(c.isCa).toBe(reference.ca);
  expect(c.altNames.map(n => "DNS:" + n).join(", ")).toBe(reference.subjectAltName);
  expect(E.pemBlocks(pem + "\n" + pem)).toHaveLength(2);
  for (const bytes of [data!.slice(0,-1), new Uint8Array([...data!,0]), Uint8Array.of(48,132,1),Uint8Array.of(48,0)]) {
    await expect(E.readCertificate(bytes)).rejects.toThrow(/certificate/i);
  }
});
