/**
 * A small key-value store on IndexedDB, for data the user has chosen to keep on this device.
 * Falls back to memory (and says so through `persistent`) when IndexedDB is unavailable,
 * for example in some private-browsing modes.
 */

export interface KV {
  /** False when values only last until the page closes (IndexedDB unavailable). */
  readonly persistent: boolean;
  get<T = unknown>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
  del(key: string): Promise<void>;
  entries(): Promise<[string, unknown][]>;
  clear(): Promise<void>;
  /** Replace all values atomically: on failure the previous values remain. */
  replace(entries: [string, unknown][]): Promise<void>;
  close(): void;
}

export const DB_NAME = "platform";
/** Bump when the database layout changes, and add a step to `upgrade`. */
export const DB_VERSION = 1;
const STORE = "kv";

/** Schema migrations, applied in order from the stored version to DB_VERSION. */
function upgrade(db: IDBDatabase, oldVersion: number) {
  // Checked by presence, not only by version, so a database created empty (e.g. by another tab
  // or a tool opening it without a version) is repaired too.
  if (oldVersion < 1 || !db.objectStoreNames.contains(STORE)) {
    if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
  }
  // Future: if (oldVersion < 2) { ... }
}

function openDb(factory: IDBFactory, name: string, version: number): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = factory.open(name, version);
    req.onupgradeneeded = (e) => upgrade(req.result, e.oldVersion);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("Database upgrade blocked by another open tab"));
  });
}

function promisify<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed"));
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
  });
}

export function memoryKV(): KV {
  const map = new Map<string, unknown>();
  return {
    persistent: false,
    async get<T>(key: string) { return map.get(key) as T | undefined; },
    async set(key, value) { map.set(key, structuredClone(value)); },
    async del(key) { map.delete(key); },
    async entries() { return [...map.entries()]; },
    async clear() { map.clear(); },
    async replace(entries) {
      const next = structuredClone(entries);
      map.clear();
      for (const [key, value] of next) map.set(key, value);
    },
    close() {},
  };
}

/** Opens the store. Never rejects: on any failure it returns a memory store instead. */
export async function openKV(name = DB_NAME, factory: IDBFactory | null = globalThis.indexedDB ?? null, onVersionChange?: () => void): Promise<KV> {
  if (!factory) return memoryKV();
  let db: IDBDatabase;
  try {
    db = await openDb(factory, name, DB_VERSION);
    if (!db.objectStoreNames.contains(STORE)) {
      // The database exists at our version but without its store: bump the version to repair it.
      const next = db.version + 1;
      db.close();
      db = await openDb(factory, name, next);
    }
  } catch {
    return memoryKV();
  }
  // Another tab upgrading or deleting the database asks us to let go.
  db.onversionchange = () => { db.close(); onVersionChange?.(); };

  const run = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const tx = db.transaction(STORE, mode);
    const result = promisify(fn(tx.objectStore(STORE)));
    await done(tx);
    return result;
  };

  return {
    persistent: true,
    get: <T>(key: string) => run("readonly", (s) => s.get(key)) as Promise<T | undefined>,
    set: async (key, value) => { await run("readwrite", (s) => s.put(value, key)); },
    del: async (key) => { await run("readwrite", (s) => s.delete(key)); },
    entries: async () => {
      const tx = db.transaction(STORE, "readonly");
      const store = tx.objectStore(STORE);
      const [keys, values] = await Promise.all([promisify(store.getAllKeys()), promisify(store.getAll())]);
      await done(tx);
      return keys.map((k, i) => [String(k), values[i]] as [string, unknown]);
    },
    clear: async () => { await run("readwrite", (s) => s.clear()); },
    replace: async (entries) => {
      // Every request is queued synchronously in one transaction. A quota/clone failure
      // aborts the clear and all puts together rather than leaving a partial workspace.
      const tx = db.transaction(STORE, "readwrite");
      const finished = done(tx);
      try {
        const store = tx.objectStore(STORE);
        store.clear();
        for (const [key, value] of entries) store.put(value, key);
      } catch (error) {
        tx.abort();
        await finished.catch(() => {});
        throw error;
      }
      await finished;
    },
    close: () => db.close(),
  };
}

/** Deletes the whole database. Resolves even if it did not exist. */
export function deleteKV(name = DB_NAME, factory: IDBFactory | null = globalThis.indexedDB ?? null): Promise<void> {
  if (!factory) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const req = factory.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error("Could not delete the database"));
    // Blocked means another tab still has it open; it closes on versionchange, then this succeeds.
    req.onblocked = () => {};
  });
}
