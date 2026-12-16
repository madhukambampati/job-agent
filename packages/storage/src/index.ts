import { validateBackupData, type BackupData } from "./backup";
import { DB_NAME, deleteKV, openKV, type KV } from "./kv";

export * from "./backup";
export * from "./kv";
export * from "./device-consent";

let shared: Promise<KV> | null = null;
/** Only previous, already stored preferences; removed in the atomic restore commit. */
export const RESTORE_JOURNAL_KEY = "system.restore-journal";

function replaceLocal(data: Record<string, string>, ls: Storage) {
  ls.clear();
  for (const [key, value] of Object.entries(data)) ls.setItem(key, value);
}

/** A closed tab before the KV commit restores the previous preferences on next opening. */
export async function recoverInterruptedRestore(kv: KV, ls?: Storage): Promise<boolean> {
  const journal = await kv.get<{ version: number; previousLocal: Record<string, string> }>(RESTORE_JOURNAL_KEY);
  if (!journal) return false;
  if (journal.version !== 1 || !journal.previousLocal) throw new Error("Restore recovery data could not be read. Your stored workspace was kept.");
  const data = validateBackupData({ localStorage: journal.previousLocal, kv: {} });
  replaceLocal(data.localStorage, ls ?? localStorage);
  await kv.del(RESTORE_JOURNAL_KEY);
  return true;
}

/** The site's one key-value store, opened on first use. */
export function getKV(): Promise<KV> {
  if (!shared) {
    // Clear all site data in another tab closes this connection. A new opt-in must
    // open the recreated database rather than reuse the closed handle.
    const current = openKV(DB_NAME, undefined, () => {
      if (shared === current) shared = null;
    }).then(async (kv) => { await recoverInterruptedRestore(kv); return kv; });
    shared = current;
  }
  return shared;
}

/** Everything this site keeps on the device, for a backup file. */
export async function collectSiteData(kv: KV, ls: Storage = localStorage): Promise<BackupData> {
  const local: Record<string, string> = {};
  for (let i = 0; i < ls.length; i++) {
    const k = ls.key(i);
    if (k !== null) local[k] = ls.getItem(k) ?? "";
  }
  return { localStorage: local, kv: Object.fromEntries((await kv.entries()).filter(([key]) => key !== RESTORE_JOURNAL_KEY)) };
}

/** Replaces everything stored on the device with a backup's contents. */
export async function restoreSiteData(data: BackupData, kv: KV, ls: Storage = localStorage): Promise<void> {
  const checked = validateBackupData(data);
  await recoverInterruptedRestore(kv, ls);
  const previous = await collectSiteData(kv, ls);
  await kv.set(RESTORE_JOURNAL_KEY, { version: 1, previousLocal: previous.localStorage });
  try {
    replaceLocal(checked.localStorage, ls);
    await kv.replace(Object.entries(checked.kv));
  } catch (error) {
    // Keep the journal if rollback is temporarily blocked, so the next startup can retry.
    try { replaceLocal(previous.localStorage, ls); await kv.del(RESTORE_JOURNAL_KEY); }
    catch { throw new Error("Restore stopped. Your previous workspace is intact; reload to recover the previous settings."); }
    throw error;
  }
}

/** Deletes everything this site has stored in this browser: local and session storage and the database. */
export async function clearAllSiteData(): Promise<void> {
  try {
    // Serialize with pending opt-in edits, which recheck consent inside the same lock.
    if (typeof navigator !== "undefined" && navigator.locks) {
      await navigator.locks.request("toolkit:remembered", () => localStorage.clear()).catch(() => localStorage.clear());
    } else localStorage.clear();
    sessionStorage.clear();
  } catch {
    /* storage unavailable */
  }
  const kv = shared ? await shared : null;
  kv?.close();
  shared = null;
  await deleteKV(DB_NAME);
}
