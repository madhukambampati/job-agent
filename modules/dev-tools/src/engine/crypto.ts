/** Hashes, HMAC, random tokens, UUIDs and a password strength estimate. Uses Web Crypto; MD5 is our own (Web Crypto lacks it). */

/** MD5 (RFC 1321). Broken for security; offered only to match old checksums. */
export function md5(data: Uint8Array): string {
  const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0);
  const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  const len = data.length;
  const total = ((len + 8) >> 6) * 64 + 64;
  const buf = new Uint8Array(total);
  buf.set(data);
  buf[len] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(total - 8, (len * 8) >>> 0, true);
  view.setUint32(total - 4, Math.floor(len / 0x20000000), true);
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  const M = new Uint32Array(16);
  for (let off = 0; off < total; off += 64) {
    for (let i = 0; i < 16; i++) M[i] = view.getUint32(off + i * 4, true);
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F: number, g: number;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      F = (F + A + K[i]! + M[g]!) >>> 0;
      A = D; D = C; C = B;
      const s = S[(i >> 4) * 4 + (i % 4)]!;
      B = (B + ((F << s) | (F >>> (32 - s)))) >>> 0;
    }
    a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
  }
  const out = new Uint8Array(16);
  const ov = new DataView(out.buffer);
  [a0, b0, c0, d0].forEach((v, i) => ov.setUint32(i * 4, v, true));
  return toHexString(out);
}

export const toHexString = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

export type HashAlgorithm = "MD5" | "SHA-1" | "SHA-256" | "SHA-384" | "SHA-512";
export const HASHES: HashAlgorithm[] = ["MD5", "SHA-1", "SHA-256", "SHA-384", "SHA-512"];

export async function hash(alg: HashAlgorithm, data: Uint8Array): Promise<string> {
  if (alg === "MD5") return md5(data);
  return toHexString(new Uint8Array(await crypto.subtle.digest(alg, data as BufferSource)));
}

export async function hmac(alg: "SHA-1" | "SHA-256" | "SHA-384" | "SHA-512", key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  if (!key.length) throw new Error("Type a secret key.");
  const k = await crypto.subtle.importKey("raw", key as BufferSource, { name: "HMAC", hash: alg }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, data as BufferSource));
}

/** Uniform random index below n, without modulo bias. */
/** Rejection sampling only works for a non-empty integer interval within one uint32. */
export function randomBelow(n: number): number {
  if (!Number.isSafeInteger(n) || n < 1 || n > 2 ** 32) throw new Error("Choose a valid whole number range.");
  const lim = Math.floor(2 ** 32 / n) * n;
  const a = new Uint32Array(1);
  for (;;) { crypto.getRandomValues(a); if (a[0]! < lim) return a[0]! % n; }
}

export type TokenAlphabet = "hex" | "base64url" | "alphanumeric" | "letters" | "digits";

export function randomToken(length: number, alphabet: TokenAlphabet): string {
  if (!Number.isInteger(length) || length < 1 || length > 1024) throw new Error("Choose a length from 1 to 1024.");
  const chars = alphabet === "hex" ? "0123456789abcdef" : alphabet === "base64url" ? "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_" : alphabet === "letters" ? "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz" : alphabet === "digits" ? "0123456789" : "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  return Array.from({ length }, () => chars[randomBelow(chars.length)]).join("");
}

export const tokenBits = (length: number, alphabet: TokenAlphabet) => Math.floor(length * Math.log2({ hex: 16, base64url: 64, alphanumeric: 62, letters: 52, digits: 10 }[alphabet]));

export function uuidV4(): string {
  return crypto.randomUUID();
}

/** UUID version 7 (RFC 9562): a millisecond timestamp then random bits, so IDs sort by creation time. */
export function uuidV7(now = Date.now()): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  let t = BigInt(now);
  for (let i = 5; i >= 0; i--) { b[i] = Number(t & 0xffn); t >>= 8n; }
  b[6] = (b[6]! & 0x0f) | 0x70;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = toHexString(b);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function uuidInfo(u: string): { version: number; variant: string; time?: Date } {
  const m = /^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})$/i.exec(u.trim());
  if (!m) throw new Error("A UUID looks like 8-4-4-4-12 hexadecimal digits.");
  const version = parseInt(m[3]![0]!, 16);
  const v = parseInt(m[4]![0]!, 16);
  const variant = v >= 0xe ? "Reserved" : v >= 0xc ? "Microsoft" : v >= 8 ? "RFC 9562" : "NCS (old)";
  const time = version === 7 ? new Date(parseInt(m[1]! + m[2]!, 16)) : undefined;
  return { version, variant, time };
}

// A short list of very common passwords and words (no personal data). Matching one makes a password weak whatever its length.
const COMMON = ["password", "123456", "12345678", "123456789", "qwerty", "abc123", "111111", "letmein", "welcome", "admin", "iloveyou", "monkey", "dragon", "football", "baseball", "sunshine", "princess", "master", "shadow", "superman", "trustno1", "passw0rd", "login", "starwars", "whatever", "freedom", "qwertyuiop", "asdfgh", "zxcvbn", "000000", "654321", "michael", "jennifer", "hello", "secret", "india", "cricket", "chennai", "mumbai", "summer", "winter", "spring", "autumn"];
const KEYBOARD = ["qwertyuiop", "asdfghjkl", "zxcvbnm", "1234567890", "0987654321"];

export interface Strength { score: 0 | 1 | 2 | 3 | 4; label: string; bits: number; crackTime: string; warnings: string[] }

// Find consecutive equal blocks, including those with an unrelated prefix
// or suffix. A trailing character should add at most one character's worth
// to a repeated phrase. Count complete copies and keep the surrounding text.
function collapseRepeat(value: string): string {
  const chars = [...value];
  let best = 0, start = 0;
  for (let width = 1; width * 2 <= chars.length; width++) {
    let run = 0;
    for (let i = width; i < chars.length; i++) {
      run = chars[i] === chars[i - width] ? run + 1 : 0;
      if (run >= width && run % width === 0 && run > best && (run >= 3 || run + width === chars.length)) {
        best = run;
        start = i + 1 - run;
      }
    }
  }
  return chars.slice(0, start).join("") + chars.slice(start + best).join("");
}

/**
 * A rough strength estimate: character-set entropy, reduced for common words, keyboard runs,
 * repeats and dates. It is an estimate, not a guarantee; it never leaves the page.
 */
export function passwordStrength(pw: string): Strength {
  const warnings: string[] = [];
  if (!pw) return { score: 0, label: "Empty", bits: 0, crackTime: "instantly", warnings: ["Type a password to check it."] };
  if (pw.length > 1024) throw new Error("Use at most 1,024 characters.");
  const chars = [...pw];
  let pool = 0;
  if (/[a-z]/.test(pw)) pool += 26;
  if (/[A-Z]/.test(pw)) pool += 26;
  if (/\d/.test(pw)) pool += 10;
  if (/[^A-Za-z0-9]/.test(pw)) pool += 33;
  if (chars.some((c) => c.codePointAt(0)! > 0x7f)) pool += 100;
  // Apply word, sequence and date penalties to a single pattern. Capping the
  // length after the penalties would let repetition cancel those penalties.
  const folded = pw.toLowerCase();
  const raw = collapseRepeat(folded);
  const repeated = raw.length < folded.length;
  let effective = Math.min(chars.length, [...raw].length);
  if (repeated) warnings.push("The same pattern repeats. Use unrelated words or generate a unique password.");
  const lower = raw.replace(/[@4]/g, "a").replace(/3/g, "e").replace(/[1!]/g, "i").replace(/0/g, "o").replace(/[5$]/g, "s").replace(/7/g, "t");
  for (const w of COMMON) if (raw.includes(w) || lower.includes(w)) { effective -= w.length - 1; warnings.push(`Contains a very common password or word, which is tried first.`); break; }
  for (const k of KEYBOARD) for (let n = k.length; n >= 4; n--) {
    let hit = false;
    for (let i = 0; i + n <= k.length; i++) if (raw.includes(k.slice(i, i + n)) || lower.includes(k.slice(i, i + n))) { effective -= n - 1; warnings.push(`Contains a keyboard or number run.`); hit = true; break; }
    if (hit) break;
  }
  const rep = /(.)\1{2,}/u.exec(raw);
  if (rep) { effective -= rep[0].length - 1; warnings.push("Repeats the same character several times."); }
  if (/(19|20)\d{2}/.test(raw)) { effective -= 3; warnings.push("Contains a year, which is easy to guess (birthdays, anniversaries)."); }
  effective = Math.max(1, effective);
  const bits = Math.round(effective * Math.log2(Math.max(pool, 10)));
  if (chars.length < 12 || (repeated && [...raw].length < 12)) warnings.push("Use a longer, unique combination of words or a password manager.");
  // Offline attack at 10 billion guesses per second against a fast hash.
  const seconds = 2 ** bits / 2 / 1e10;
  const crackTime = seconds < 1 ? "instantly" : seconds < 3600 ? `${Math.ceil(seconds / 60)} minutes` : seconds < 86400 * 2 ? `${Math.ceil(seconds / 3600)} hours` : seconds < 31536e3 * 2 ? `${Math.ceil(seconds / 86400)} days` : seconds < 31536e3 * 1e6 ? `${Math.ceil(seconds / 31536e3).toLocaleString("en")} years` : "millions of years or more";
  const score = (bits < 28 ? 0 : bits < 40 ? 1 : bits < 60 ? 2 : bits < 80 ? 3 : 4) as Strength["score"];
  return { score, label: ["Very weak", "Weak", "Fair", "Strong", "Very strong"][score]!, bits, crackTime, warnings };
}
