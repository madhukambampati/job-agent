import { useCallback, useState, useSyncExternalStore } from "react";

/**
 * Serialize updates across tabs, with one last synchronous write on navigation.
 * A page can be discarded before the browser runs its pending lock callback.
 * Each edit re-reads consent and storage inside commit, including on pagehide.
 */
export async function commitRemembered<T>(commit: () => T): Promise<T> {
  if (!navigator.locks) return commit();
  let completed: { value: T } | undefined;
  const once = () => {
    if (!completed) completed = { value: commit() };
    return completed.value;
  };
  const flush = () => { try { once(); } catch { /* the lock callback handles storage failures */ } };
  window.addEventListener("pagehide", flush, { once: true });
  try {
    return await navigator.locks.request("toolkit:remembered", once);
  } finally {
    window.removeEventListener("pagehide", flush);
  }
}

type Fields<T> = { [K in keyof T]: string };
type Records<T> = {
  read(): T;
  save(before: T, after: T): void;
  clear(): void;
  matches(key: string): boolean;
};
type Options<T> = { records?: Records<T>; flag: string; keys: Fields<T>; initial: T; enabledValue?: string; singleDraft?: boolean; normalize?: (data: T) => T };
type Snapshot<T> = { data: T; remember: boolean; warning: string };

/**
 * Keep opt-in records in their original backup format. Only explicit edits write.
 * A patch may run twice (optimistic view, then latest saved data under the lock).
 * Capture input values and IDs before calling edit.
 */
export function createRememberedStore<T extends object>({ flag, keys, initial, enabledValue = "true", singleDraft, normalize, records }: Options<T>) {
  const fields = Object.keys(keys) as (keyof T)[];
  const listeners = new Set<() => void>();
  const empty = { data: initial, remember: false, warning: "" };
  const failed = "Could not save these changes. Check your browser storage and keep a copy before leaving.";
  const conflict = "Another tab saved a different copy. Saving is paused here. Copy your changes before reloading.";
  let current: Snapshot<T> = empty;
  let generation = 0;
  let pending = 0;

  function read(): T | null {
    if (localStorage.getItem(flag) !== enabledValue) return null;
    if (records) return records.read();
    const data = { ...initial };
    for (const field of fields) {
      const raw = localStorage.getItem(keys[field]);
      if (raw === null) continue;
      const value = JSON.parse(raw);
      if (value === null || typeof value !== typeof initial[field] || Array.isArray(value) !== Array.isArray(initial[field])) {
        throw new Error("Invalid saved record");
      }
      data[field] = value;
    }
    return normalize ? normalize(data) : data;
  }

  function publish(next: Snapshot<T>) {
    current = next;
    listeners.forEach(listener => listener());
  }
  function reset(next: Snapshot<T>) {
    generation++;
    pending = 0;
    publish(next);
  }
  function refresh() {
    try {
      const data = read();
      if (!data) reset(empty);
      else if (singleDraft && current.remember && !pending && JSON.stringify(data) !== JSON.stringify(current.data)) {
        reset({ ...current, remember: false, warning: conflict });
      } else if (!pending) publish({ data, remember: true, warning: "" });
    } catch {
      reset({ ...current, remember: false, warning: "Could not read saved data. Check your browser storage before saving again." });
    }
  }
  if (typeof window !== "undefined") refresh();

  function onStorage(e: StorageEvent) {
    if (!current.remember || e.storageArea !== localStorage) return;
    if (e.key === null || (e.key === flag && e.newValue !== enabledValue)) reset(empty);
    else if (e.key === flag || records?.matches(e.key) || fields.some(k => keys[k] === e.key)) refresh();
  }
  function resume() { if (current.remember) refresh(); }
  function subscribe(listener: () => void) {
    listeners.add(listener);
    if (listeners.size === 1) {
      window.addEventListener("storage", onStorage);
      window.addEventListener("pageshow", resume);
      resume();
    }
    return () => {
      listeners.delete(listener);
      if (!listeners.size) {
        window.removeEventListener("storage", onStorage);
        window.removeEventListener("pageshow", resume);
      }
    };
  }
  function setRemember(on: boolean) {
    if (on === current.remember) return;
    try {
      if (on) {
        if (localStorage.getItem(flag) === enabledValue &&
            !window.confirm("Replace the data another tab has saved for this tool with this tab’s copy?")) return;
        if (records) {
          const previousFlag = localStorage.getItem(flag);
          const before = records.read();
          localStorage.setItem(flag, enabledValue);
          try { records.save(before, current.data); }
          catch (error) {
            if (previousFlag === null) localStorage.removeItem(flag);
            else localStorage.setItem(flag, previousFlag);
            throw error;
          }
        } else {
          const previous = fields.map(field => [keys[field], localStorage.getItem(keys[field])] as const);
          try {
            for (const field of fields) localStorage.setItem(keys[field], JSON.stringify(current.data[field]));
            localStorage.setItem(flag, enabledValue);
          } catch (error) {
            // Do not leave a partial record in a backup if the quota is reached.
            for (const [key, value] of previous) {
              if (value === null) localStorage.removeItem(key);
              else localStorage.setItem(key, value);
            }
            throw error;
          }
        }
      } else {
        localStorage.removeItem(flag);
        if (records) records.clear();
        else for (const field of fields) localStorage.removeItem(keys[field]);
      }
      reset({ data: current.data, remember: on, warning: "" });
    } catch {
      publish({ ...current, warning: "Could not change the saving preference. Check your browser storage." });
    }
  }

  function edit(change: (data: T) => T) {
    const token = generation;
    const before = current.data;
    const data = change(before);
    if (!current.remember) { publish({ ...current, data }); return; }
    pending++;
    publish({ ...current, data });
    function save() {
      if (token !== generation) return;
      // The event announcing a clear or a change can still be queued in this tab.
      const latest = read();
      if (!latest) { reset(empty); return; }
      if (singleDraft && JSON.stringify(before) !== JSON.stringify(latest)) {
        reset({ ...current, remember: false, warning: conflict });
        return;
      }
      const next = change(latest);
      if (next === latest && data !== before) {
        reset({ data: latest, remember: true, warning: "This edit conflicts with a change from another tab. Review the latest entries and try again." });
        return;
      }
      if (records) records.save(latest, next);
      else for (const field of fields) {
        if (next[field] !== latest[field]) localStorage.setItem(keys[field], JSON.stringify(next[field]));
      }
      if (--pending === 0) publish({ data: records ? records.read() : next, remember: true, warning: "" });
    }
    function fail() {
      if (token === generation) reset({ ...current, remember: false, warning: failed });
    }
    void commitRemembered(save).catch(fail);
  }
  return { subscribe, get: () => current, edit, setRemember };
}

export function useRememberedFields<T extends object>(options: Options<T>) {
  const [store] = useState(() => createRememberedStore(options));
  const snapshot = useSyncExternalStore(store.subscribe, store.get, store.get);
  return { ...snapshot, edit: store.edit, setRemember: store.setRemember };
}

// A document cannot be merged by row. Keep an unsaved draft if another tab edits it.
export function useRememberedDraft<T>(key: string, initial: T, flag: string, enabledValue = "on") {
  const { data, edit, ...saving } = useRememberedFields({
    keys: { value: key }, initial: { value: initial }, flag, enabledValue, singleDraft: true,
  });
  const setValue = useCallback((value: T) => edit(() => ({ value })), [edit]);
  return { ...saving, value: data.value, setValue };
}
