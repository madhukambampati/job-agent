/**
 * Where the careers workspace (résumé, drafts, tracker) lives.
 *
 * By default it is kept in memory only and is gone when the tab closes (audit F9: sensitive data
 * is stored only after an explicit choice). When the user turns on "Remember on this device",
 * it is written to IndexedDB on every change; turning it off deletes the stored copy.
 */
import { useSyncExternalStore } from "react";
import { getKV, type KV } from "@platform/storage";
import { tNow } from "@/i18n";
import { getState, hydrate, isEmptyWorkspace, onLocalChange, serialize, setSyncStatus } from "./store";

export const WORKSPACE_KEY = "careers.workspace";
export const REMEMBER_KEY = "careers.remember";
/** Where versions before the platform kept the workspace, automatically and without asking. */
const LEGACY_KEY = "job-agent.workspace.v1";
/** Set until the user answers the migration notice, which may be on a later page. */
const NOTICE_KEY = "careers.migrationNotice";

function setNoticePending(on: boolean) {
  try {
    if (on) localStorage.setItem(NOTICE_KEY, "1");
    else localStorage.removeItem(NOTICE_KEY);
  } catch {
    /* unavailable */
  }
}

function noticePending(): boolean {
  try {
    return localStorage.getItem(NOTICE_KEY) === "1";
  } catch {
    return false;
  }
}

export interface WorkspacePersistence {
  ready: boolean;
  remember: boolean;
  /** False when the browser offers no persistent storage (e.g. some private modes). */
  available: boolean;
  /** True once, after moving a workspace an earlier version saved without asking. */
  migrated: boolean;
}

let status: WorkspacePersistence = { ready: false, remember: false, available: true, migrated: false };
const listeners = new Set<() => void>();
let kv: KV | null = null;
let restorePaused = false;

function update(patch: Partial<WorkspacePersistence>) {
  status = { ...status, ...patch };
  listeners.forEach((l) => l());
}

function readRemember(): boolean {
  try {
    return localStorage.getItem(REMEMBER_KEY) === "on";
  } catch {
    return false;
  }
}

function writeRemember(on: boolean) {
  try {
    if (on) localStorage.setItem(REMEMBER_KEY, "on");
    else localStorage.removeItem(REMEMBER_KEY);
  } catch {
    /* preference only */
  }
}

async function save() {
  if (!kv || !status.remember || restorePaused) return;
  try {
    await kv.set(WORKSPACE_KEY, serialize(getState()));
    setSyncStatus({ kind: "guest" });
  } catch (error) {
    const full = error instanceof DOMException && error.name === "QuotaExceededError";
    setSyncStatus({ kind: "error", message: tNow(full ? "workspace.storageFull" : "workspace.saveFailed") });
  }
}

// Writes are chained so a slow write can never land after a newer one.
let queue: Promise<void> = Promise.resolve();
function enqueueSave() {
  queue = queue.then(save);
  return queue;
}

/** Drain writes before a restore; keep stale in-memory state from overwriting restored data. */
export async function pauseWorkspaceForRestore(): Promise<() => void> {
  restorePaused = true;
  await queue;
  return () => { restorePaused = false; };
}

/** Loads a remembered workspace (or migrates a legacy one) and starts saving changes if asked to. */
export async function initWorkspaceStorage(open: () => Promise<KV> = getKV) {
  kv = await open();
  let remember = readRemember() && kv.persistent;
  let migrated = false;

  let legacy: string | null = null;
  try {
    legacy = localStorage.getItem(LEGACY_KEY);
  } catch {
    /* unavailable */
  }

  // Only adopt stored data if nothing was entered while storage was opening.
  const untouched = isEmptyWorkspace(getState());
  if (legacy !== null) {
    if (untouched) hydrate(legacy, true);
    if (kv.persistent) {
      // An earlier version saved this without asking. Keep it (deleting someone's tracker silently
      // would be worse), move it to the new store, and tell the user so they can choose.
      remember = true;
      if (!isEmptyWorkspace(getState())) setNoticePending(true);
      writeRemember(true);
      await kv.set(WORKSPACE_KEY, serialize(getState()));
    }
    try {
      localStorage.removeItem(LEGACY_KEY);
    } catch {
      /* unavailable */
    }
  } else if (remember && untouched) {
    const saved = await kv.get<string>(WORKSPACE_KEY);
    if (typeof saved === "string") hydrate(saved, true);
  }

  migrated = remember && noticePending();
  update({ ready: true, remember, available: kv.persistent, migrated });
  if (remember) await enqueueSave();
  onLocalChange(() => {
    if (status.remember) void enqueueSave();
  });
}

export async function setRemember(on: boolean) {
  if (on && !status.available) return;
  writeRemember(on);
  setNoticePending(false);
  update({ remember: on, migrated: false });
  if (on) {
    await enqueueSave();
  } else {
    queue = queue.then(async () => {
      await kv?.del(WORKSPACE_KEY);
    });
    await queue;
  }
}

export function dismissMigrationNotice() {
  setNoticePending(false);
  update({ migrated: false });
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useWorkspacePersistence(): WorkspacePersistence {
  return useSyncExternalStore(subscribe, () => status, () => status);
}
