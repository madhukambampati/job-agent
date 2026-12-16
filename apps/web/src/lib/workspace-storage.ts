/**
 * Where the careers workspace (résumé, drafts, tracker) lives.
 *
 * By default it is kept in memory only and is gone when the tab closes (audit F9: sensitive data
 * is stored only after an explicit choice). When the user turns on "Remember on this device",
 * it is written to IndexedDB on every change; turning it off deletes the stored copy.
 */
import { useSyncExternalStore } from "react";
import { deviceConsent, getKV, type KV } from "@platform/storage";
import { careerKitLive } from "./products";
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
let openStore = getKV;
let restorePaused = false;

function update(patch: Partial<WorkspacePersistence>) {
  status = { ...status, ...patch };
  listeners.forEach((l) => l());
}

const consent = deviceConsent(REMEMBER_KEY, "on", () => {
  if (!status.remember) return;
  update({ remember: false, migrated: false });
  setSyncStatus({ kind: "guest" });
});

async function save(revision: number) {
  if (!status.remember || restorePaused || !consent.active(revision)) return;
  try {
    const kv = await openStore();
    if (!consent.active(revision) || restorePaused) return;
    if (!kv.persistent) {
      update({ remember: false, available: false, migrated: false });
      return;
    }
    await kv.set(WORKSPACE_KEY, serialize(getState()));
    if (consent.active(revision)) setSyncStatus({ kind: "guest" });
  } catch (error) {
    if (!consent.active(revision)) return;
    const full = error instanceof DOMException && error.name === "QuotaExceededError";
    setSyncStatus({ kind: "error", message: tNow(full ? "workspace.storageFull" : "workspace.saveFailed") });
  }
}

// Writes are chained so a slow write can never land after a newer one.
let queue: Promise<void> = Promise.resolve();
function enqueueSave() {
  const revision = consent.revision;
  queue = queue.then(() => save(revision));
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
  openStore = open;
  const kv = await openStore();
  // Opening the database recovers interrupted site restores. Leave saved Careers
  // data in place for backup or deletion without loading or migrating a résumé.
  if (!careerKitLive) {
    update({ ready: true, available: kv.persistent });
    return;
  }
  let remember = consent.read() && kv.persistent;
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
      if (!isEmptyWorkspace(getState())) setNoticePending(true);
      consent.write(true);
      const revision = consent.revision;
      if (consent.active(revision)) await kv.set(WORKSPACE_KEY, serialize(getState()));
      remember = consent.active(revision);
    }
    try {
      // Never discard a legacy copy when the destination or its preference was blocked.
      if (remember) localStorage.removeItem(LEGACY_KEY);
    } catch {
      /* unavailable */
    }
  } else if (remember && untouched) {
    const revision = consent.revision;
    const saved = await kv.get<string>(WORKSPACE_KEY);
    remember = consent.active(revision);
    if (remember && typeof saved === "string") hydrate(saved, true);
  }

  migrated = remember && noticePending();
  update({ ready: true, remember, available: kv.persistent, migrated });
  if (remember) await enqueueSave();
  onLocalChange(() => {
    if (status.remember) void enqueueSave();
  });
}

export async function setRemember(on: boolean) {
  if (on && (!careerKitLive || !status.available)) return;
  consent.write(on);
  setSyncStatus({ kind: "guest" });
  setNoticePending(false);
  update({ remember: on, migrated: false });
  if (on) {
    await enqueueSave();
  } else {
    const revision = consent.revision;
    queue = queue.then(async () => {
      const kv = await openStore();
      if (revision === consent.revision && !consent.read()) await kv.del(WORKSPACE_KEY);
    });
    await queue;
  }
}

export function dismissMigrationNotice() {
  setNoticePending(false);
  update({ migrated: false });
}

function subscribe(l: () => void) {
  // Deleting a group on My data does not fire a storage event in the same tab.
  if (status.remember) consent.active(consent.revision);
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useWorkspacePersistence(): WorkspacePersistence {
  return useSyncExternalStore(subscribe, () => status, () => status);
}
