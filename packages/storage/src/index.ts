import type { BackupData } from "./backup";
import { DB_NAME, deleteKV, openKV, type KV } from "./kv";

export * from "./backup";
export * from "./kv";

let shared: Promise<KV> | null = null;

/** The site's one key-value store, opened on first use. */
export function getKV(): Promise<KV> {
  shared ??= openKV();
  return shared;
}

/** Everything this site keeps on the device, for a backup file. */
export async function collectSiteData(kv: KV, ls: Storage = localStorage): Promise<BackupData> {
  const local: Record<string, string> = {};
  for (let i = 0; i < ls.length; i++) {
    const k = ls.key(i);
    if (k !== null) local[k] = ls.getItem(k) ?? "";
  }
  return { localStorage: local, kv: Object.fromEntries(await kv.entries()) };
}

/** Replaces everything stored on the device with a backup's contents. */
export async function restoreSiteData(data: BackupData, kv: KV, ls: Storage = localStorage): Promise<void> {
  await kv.clear();
  for (const [k, v] of Object.entries(data.kv)) await kv.set(k, v);
  ls.clear();
  for (const [k, v] of Object.entries(data.localStorage)) ls.setItem(k, v);
}

/** Deletes everything this site has stored in this browser: local and session storage and the database. */
export async function clearAllSiteData(): Promise<void> {
  try {
    localStorage.clear();
    sessionStorage.clear();
  } catch {
    /* storage unavailable */
  }
  const kv = shared ? await shared : null;
  kv?.close();
  shared = null;
  await deleteKV(DB_NAME);
}
