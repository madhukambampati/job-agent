/** Files locked with a passphrase. Layout: "TKF1", 16 bytes salt, 12 bytes nonce, then AES-256-GCM of the name's length (2 bytes), the name and the content. */
const MAGIC = [0x54, 0x4b, 0x46, 0x31], ROUNDS = 600_000;
export const MAX_LOCK = 500 * 1024 * 1024, MAX_UNZIP = 1024 ** 3;
const key = async (pass: string, salt: Uint8Array<ArrayBuffer>, use: KeyUsage) => crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ROUNDS }, await crypto.subtle.importKey("raw", new TextEncoder().encode(pass.normalize("NFC")), "PBKDF2", false, ["deriveKey"]), { name: "AES-GCM", length: 256 }, false, [use]);
export async function lockFile(name: string, bytes: Uint8Array, pass: string): Promise<Uint8Array<ArrayBuffer>> {
  if (pass.length < 8) throw new Error("Use a passphrase of at least 8 characters.");
  const n = new TextEncoder().encode(name).slice(0, 65535), plain = new Uint8Array(2 + n.length + bytes.length);
  plain[0] = n.length >> 8; plain[1] = n.length & 255; plain.set(n, 2); plain.set(bytes, 2 + n.length);
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(pass, salt, "encrypt"), plain));
  const out = new Uint8Array(32 + data.length); out.set(MAGIC); out.set(salt, 4); out.set(iv, 20); out.set(data, 32); return out;
}
export const isLocked = (b: Uint8Array) => MAGIC.every((m, i) => b[i] === m) && b.length >= 50;
export async function unlockFile(b: Uint8Array, pass: string): Promise<{ name: string; bytes: Uint8Array }> {
  if (!isLocked(b)) throw new Error("This file wasn't locked with this tool.");
  let plain: Uint8Array;
  try { plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(20, 32) }, await key(pass, b.slice(4, 20), "decrypt"), b.slice(32))); }
  catch { throw new Error("Wrong passphrase, or the file was changed."); }
  const n = plain[0]! * 256 + plain[1]!;
  return { name: baseName(new TextDecoder().decode(plain.subarray(2, 2 + n))), bytes: plain.slice(2 + n) };
}
/** The last part of a path, without characters that systems refuse. */
// eslint-disable-next-line no-control-regex -- control characters are what this removes
export const baseName = (path: string) => (path.split(/[\\/]/).filter(Boolean).at(-1) ?? "").replace(/[\u0000-\u001f<>:"|?*]/g, "_").replace(/^\.+$/, "") || "file";
