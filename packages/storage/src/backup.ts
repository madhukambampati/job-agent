/**
 * Backup files: everything the site has stored on this device, in one JSON file the user keeps.
 * Optionally encrypted with a passphrase (PBKDF2-SHA-256 → AES-256-GCM, Web Crypto only).
 * Nothing here touches the network.
 */

export const BACKUP_FORMAT = "platform-backup";
export const BACKUP_VERSION = 1;
/** OWASP 2023 guidance for PBKDF2-HMAC-SHA256. */
export const PBKDF2_ITERATIONS = 600_000;
export const MAX_BACKUP_BYTES = 50 * 1024 * 1024;

export interface BackupData {
  /** Preferences and small opt-in values (string values, as localStorage holds them). */
  localStorage: Record<string, string>;
  /** Values from the IndexedDB key-value store. */
  kv: Record<string, unknown>;
}

interface Envelope {
  format: typeof BACKUP_FORMAT;
  version: number;
  createdAt: string;
  encrypted: boolean;
  data?: BackupData;
  crypto?: { kdf: "PBKDF2-SHA-256"; iterations: number; salt: string; iv: string; cipher: "AES-256-GCM"; ciphertext: string };
}

export type BackupErrorCode = "not-backup" | "newer-version" | "needs-passphrase" | "wrong-passphrase" | "corrupt" | "too-large";

export class BackupError extends Error {
  constructor(public code: BackupErrorCode, message: string) {
    super(message);
    this.name = "BackupError";
  }
}

function toB64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromB64(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

function validateData(d: unknown): BackupData {
  if (!d || typeof d !== "object") throw new BackupError("corrupt", "The backup file is damaged.");
  const { localStorage: ls, kv } = d as Partial<BackupData>;
  if (!ls || typeof ls !== "object" || Array.isArray(ls) || !kv || typeof kv !== "object" || Array.isArray(kv)) {
    throw new BackupError("corrupt", "The backup file is damaged.");
  }
  const cleanLs: Record<string, string> = {};
  for (const [k, v] of Object.entries(ls)) if (typeof v === "string") cleanLs[k] = v;
  return { localStorage: cleanLs, kv: { ...kv } };
}

export async function createBackup(data: BackupData, passphrase?: string, now = new Date()): Promise<string> {
  const base = { format: BACKUP_FORMAT, version: BACKUP_VERSION, createdAt: now.toISOString() } as const;
  if (!passphrase) return JSON.stringify({ ...base, encrypted: false, data } satisfies Envelope, null, 2);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt, PBKDF2_ITERATIONS);
  const plain = new TextEncoder().encode(JSON.stringify(data));
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain));
  const env: Envelope = {
    ...base,
    encrypted: true,
    crypto: { kdf: "PBKDF2-SHA-256", iterations: PBKDF2_ITERATIONS, salt: toB64(salt), iv: toB64(iv), cipher: "AES-256-GCM", ciphertext: toB64(ciphertext) },
  };
  return JSON.stringify(env, null, 2);
}

/** Says whether a backup needs a passphrase, without decrypting it. */
export function inspectBackup(text: string): { encrypted: boolean; createdAt: string } {
  const env = parseEnvelope(text);
  return { encrypted: env.encrypted, createdAt: env.createdAt };
}

function parseEnvelope(text: string): Envelope {
  if (text.length > MAX_BACKUP_BYTES) throw new BackupError("too-large", "This file is too large to be a backup from this site.");
  let env: Partial<Envelope>;
  try {
    env = JSON.parse(text);
  } catch {
    throw new BackupError("not-backup", "This is not a backup file from this site.");
  }
  if (!env || env.format !== BACKUP_FORMAT) throw new BackupError("not-backup", "This is not a backup file from this site.");
  if (typeof env.version !== "number" || env.version > BACKUP_VERSION) {
    throw new BackupError("newer-version", "This backup was made by a newer version of the site. Reload the page to update, then try again.");
  }
  return env as Envelope;
}

export async function readBackup(text: string, passphrase?: string): Promise<BackupData> {
  const env = parseEnvelope(text);
  if (!env.encrypted) return validateData(env.data);
  const c = env.crypto;
  if (!c || typeof c.ciphertext !== "string" || typeof c.salt !== "string" || typeof c.iv !== "string" || typeof c.iterations !== "number") {
    throw new BackupError("corrupt", "The backup file is damaged.");
  }
  if (!passphrase) throw new BackupError("needs-passphrase", "This backup is protected. Enter its passphrase.");
  let plain: ArrayBuffer;
  try {
    const key = await deriveKey(passphrase, fromB64(c.salt), c.iterations);
    plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(c.iv) }, key, fromB64(c.ciphertext));
  } catch {
    // AES-GCM authentication fails for a wrong passphrase and for a tampered file alike.
    throw new BackupError("wrong-passphrase", "The passphrase is wrong, or the file has been changed.");
  }
  try {
    return validateData(JSON.parse(new TextDecoder().decode(plain)));
  } catch (e) {
    if (e instanceof BackupError) throw e;
    throw new BackupError("corrupt", "The backup file is damaged.");
  }
}
