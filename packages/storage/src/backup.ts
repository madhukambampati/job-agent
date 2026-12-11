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

export type BackupErrorCode = "not-backup" | "newer-version" | "unsupported-version" | "needs-passphrase" | "wrong-passphrase" | "corrupt" | "too-large";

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

/** Validate the whole payload before any destination data is touched. */
export function validateBackupData(d: unknown): BackupData {
  if (!d || typeof d !== "object") throw new BackupError("corrupt", "The backup file is damaged.");
  const { localStorage: ls, kv } = d as Partial<BackupData>;
  if (!ls || typeof ls !== "object" || Array.isArray(ls) || !kv || typeof kv !== "object" || Array.isArray(kv)) {
    throw new BackupError("corrupt", "The backup file is damaged.");
  }
  const unsafe = (key: string) => ["__proto__", "constructor", "prototype", "system.restore-journal"].includes(key);
  if (Object.entries(ls).some(([k, v]) => unsafe(k) || typeof v !== "string") || Object.keys(kv).some(unsafe)) {
    throw new BackupError("corrupt", "The backup contains invalid stored values. Nothing was restored.");
  }
  try { return structuredClone({ localStorage: { ...ls }, kv: { ...kv } }) as BackupData; }
  catch { throw new BackupError("corrupt", "The backup contains values this browser cannot restore."); }
}

export async function createBackup(data: BackupData, passphrase?: string, now = new Date()): Promise<string> {
  data = validateBackupData(data);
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
  if (!env.encrypted) validateBackupData(env.data);
  else validateCrypto(env.crypto);
  return { encrypted: env.encrypted, createdAt: env.createdAt };
}

function parseEnvelope(text: string): Envelope {
  if (text.length > MAX_BACKUP_BYTES || new TextEncoder().encode(text).length > MAX_BACKUP_BYTES) throw new BackupError("too-large", "This file is too large to be a backup from this site.");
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
  if (env.version !== BACKUP_VERSION) throw new BackupError("unsupported-version", "This backup version is not supported. Nothing was restored.");
  if (typeof env.encrypted !== "boolean" || typeof env.createdAt !== "string") throw new BackupError("corrupt", "The backup file is damaged.");
  return env as Envelope;
}

function validateCrypto(c: Envelope["crypto"]): NonNullable<Envelope["crypto"]> {
  if (!c || c.kdf !== "PBKDF2-SHA-256" || c.cipher !== "AES-256-GCM" || !Number.isInteger(c.iterations) || c.iterations < 10_000 || c.iterations > 1_000_000 ||
      typeof c.ciphertext !== "string" || typeof c.salt !== "string" || typeof c.iv !== "string") throw new BackupError("corrupt", "The backup encryption details are damaged or unsupported.");
  try {
    if (fromB64(c.salt).length !== 16 || fromB64(c.iv).length !== 12 || fromB64(c.ciphertext).length < 16) throw new Error();
  } catch { throw new BackupError("corrupt", "The backup encryption details are damaged."); }
  return c;
}

export async function readBackup(text: string, passphrase?: string): Promise<BackupData> {
  const env = parseEnvelope(text);
  if (!env.encrypted) return validateBackupData(env.data);
  const c = validateCrypto(env.crypto);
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
    return validateBackupData(JSON.parse(new TextDecoder().decode(plain)));
  } catch (e) {
    if (e instanceof BackupError) throw e;
    throw new BackupError("corrupt", "The backup file is damaged.");
  }
}
