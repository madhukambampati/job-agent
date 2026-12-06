/** Text encodings: Base64, URL, HTML entities, and JWT decoding. All UTF-8. */

const enc = new TextEncoder();
const dec = new TextDecoder("utf-8", { fatal: true });

export function bytesToBase64(b: Uint8Array, urlSafe = false): string {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  const out = btoa(s);
  return urlSafe ? out.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : out;
}

export function base64ToBytes(text: string): Uint8Array {
  let s = text.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  if (s.startsWith("data:")) s = s.slice(s.indexOf(",") + 1);
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(s)) throw new Error("This isn't Base64: it contains characters other than A–Z, a–z, 0–9, +, / (or - and _) and = at the end.");
  if (s.length % 4 === 1) throw new Error("This Base64 is cut short: its length is impossible.");
  s = s.padEnd(Math.ceil(s.length / 4) * 4, "=");
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export const base64Encode = (text: string, urlSafe = false) => bytesToBase64(enc.encode(text), urlSafe);

export function base64Decode(text: string): string {
  const bytes = base64ToBytes(text);
  try { return dec.decode(bytes); } catch { throw new Error("The decoded data isn't UTF-8 text (it may be a picture or other file). Use the file option to save it."); }
}

export function urlEncode(text: string, whole = false): string {
  return whole ? encodeURI(text) : encodeURIComponent(text);
}

export function urlDecode(text: string, plusIsSpace = true): string {
  try { return decodeURIComponent(plusIsSpace ? text.replace(/\+/g, " ") : text); } catch { throw new Error("This contains a % that isn't followed by a valid UTF-8 code (such as %20)."); }
}

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", copy: "©", reg: "®", trade: "™", hellip: "…", mdash: "—", ndash: "–", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", euro: "€", pound: "£", yen: "¥", cent: "¢", sect: "§", deg: "°", plusmn: "±", times: "×", divide: "÷", middot: "·", bull: "•", laquo: "«", raquo: "»", iexcl: "¡", iquest: "¿", para: "¶", micro: "µ", frac12: "½", frac14: "¼", frac34: "¾", rarr: "→", larr: "←", uarr: "↑", darr: "↓", hearts: "♥", check: "✓" };

/** Escapes &, <, >, " and '; with `all`, every non-ASCII character becomes a numeric reference too. */
export function htmlEncode(text: string, all = false): string {
  let out = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  if (all) out = [...out].map((c) => (c.codePointAt(0)! > 126 ? `&#${c.codePointAt(0)};` : c)).join("");
  return out;
}

export function htmlDecode(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : m;
    }
    return NAMED[e.toLowerCase()] ?? m;
  });
}

export interface DecodedJwt {
  header: Record<string, unknown>;
  payload: unknown;
  signature: string;
  times: { claim: string; date: Date }[];
  expired: boolean | null;
}

/** Splits and decodes a JSON Web Token. The signature is NOT checked: that needs the key. */
export function decodeJwt(token: string, now = Date.now()): DecodedJwt {
  const parts = token.trim().replace(/^Bearer\s+/i, "").split(".");
  if (parts.length !== 3) throw new Error(parts.length === 5 ? "This is an encrypted token (JWE): its contents can't be read without the key." : "A JWT has three parts separated by dots (header.payload.signature).");
  const part = (s: string, what: string) => {
    try { return JSON.parse(base64Decode(s)); } catch { throw new Error(`The ${what} isn't Base64url-encoded JSON.`); }
  };
  const header = part(parts[0]!, "header");
  const payload = part(parts[1]!, "payload");
  const times: DecodedJwt["times"] = [];
  let expired: boolean | null = null;
  if (payload && typeof payload === "object") {
    for (const claim of ["iat", "nbf", "exp", "auth_time"]) {
      const v = (payload as Record<string, unknown>)[claim];
      if (typeof v === "number" && Number.isFinite(v)) times.push({ claim, date: new Date(v * 1000) });
    }
    const exp = (payload as Record<string, unknown>).exp;
    if (typeof exp === "number") expired = exp * 1000 < now;
  }
  return { header, payload, signature: parts[2]!, times, expired };
}
