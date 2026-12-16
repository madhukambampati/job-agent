import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it, vi } from "vitest";
import {
  BackupError, collectSiteData, createBackup, deleteKV, inspectBackup, memoryKV, openKV, readBackup, restoreSiteData, type BackupData,
  recoverInterruptedRestore, RESTORE_JOURNAL_KEY, deviceConsent, getKV,
} from "../src";

class MemoryStorage implements Storage {
  private m = new Map<string, string>();
  get length() { return this.m.size; }
  clear() { this.m.clear(); }
  getItem(k: string) { return this.m.get(k) ?? null; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  removeItem(k: string) { this.m.delete(k); }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
}

describe("device consent", () => {
  it("ignores stale completions after a clear, restore or re-enable", () => {
    const storage = new MemoryStorage();
    const tab = new EventTarget();
    vi.stubGlobal("window", tab);
    vi.stubGlobal("localStorage", storage);
    try {
      const revoked = vi.fn();
      const consent = deviceConsent("studio.assets.remember", "1", revoked);
      consent.write(true);
      const original = consent.revision;
      // A queued edit can run before the event from another tab reaches this one.
      storage.clear();
      expect(consent.active(original)).toBe(false);
      expect(revoked).toHaveBeenCalledOnce();
      consent.write(true);
      const fresh = consent.revision;
      expect(consent.active(original)).toBe(false);
      expect(consent.active(fresh)).toBe(true);
      // Restore clears and re-creates the same flag before the old tab gets the event.
      tab.dispatchEvent(Object.assign(new Event("storage"), { storageArea: storage, key: null }));
      expect(consent.active(fresh)).toBe(false);
      expect(revoked).toHaveBeenCalledTimes(2);
      expect(storage.getItem("studio.assets.remember")).toBe("1");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("reopens the shared database after a different tab deletes it", async () => {
    const before = await getKV();
    await before.set("studio.assets", ["old"]);
    await deleteKV();
    const after = await getKV();
    expect(after).not.toBe(before);
    expect(await after.entries()).toEqual([]);
    await after.set("studio.assets", ["new"]);
    expect(await after.get("studio.assets")).toEqual(["new"]);
    await deleteKV();
  });
});

describe("openKV", () => {
  it("stores, lists, deletes and clears values, and keeps them across reopen", async () => {
    const factory = new IDBFactory();
    const kv = await openKV("t1", factory);
    expect(kv.persistent).toBe(true);
    await kv.set("a", { n: 1, list: [1, 2] });
    await kv.set("b", "text");
    expect(await kv.get("a")).toEqual({ n: 1, list: [1, 2] });
    expect(await kv.get("missing")).toBeUndefined();
    kv.close();

    const again = await openKV("t1", factory);
    expect((await again.entries()).sort()).toEqual([["a", { n: 1, list: [1, 2] }], ["b", "text"]]);
    await again.del("a");
    expect(await again.get("a")).toBeUndefined();
    await again.clear();
    expect(await again.entries()).toEqual([]);
    again.close();
  });

  it("falls back to memory without IndexedDB", async () => {
    const kv = await openKV("t2", null);
    expect(kv.persistent).toBe(false);
    await kv.set("x", 1);
    expect(await kv.get("x")).toBe(1);
  });

  it("repairs a database that exists without its store", async () => {
    const factory = new IDBFactory();
    await new Promise<void>((resolve) => {
      const req = factory.open("t4");
      req.onsuccess = () => { req.result.close(); resolve(); };
    });
    const kv = await openKV("t4", factory);
    await kv.set("k", "v");
    expect(await kv.get("k")).toBe("v");
    kv.close();
  });

  it("deleteKV removes the database", async () => {
    const factory = new IDBFactory();
    const kv = await openKV("t3", factory);
    await kv.set("k", "v");
    kv.close();
    await deleteKV("t3", factory);
    const fresh = await openKV("t3", factory);
    expect(await fresh.entries()).toEqual([]);
    fresh.close();
  });
});

const sample: BackupData = { localStorage: { "calc.angle": "rad", "invoice.remember": "on" }, kv: { "careers.workspace": "{\"resume\":null}", n: 5 } };

describe("backups", () => {
  it("round-trips a plain backup", async () => {
    const text = await createBackup(sample, undefined, new Date("2026-12-05T10:00:00Z"));
    expect(inspectBackup(text)).toEqual({ encrypted: false, createdAt: "2026-12-05T10:00:00.000Z" });
    expect(await readBackup(text)).toEqual(sample);
  });

  it("encrypts with a passphrase so the contents are not readable", async () => {
    const text = await createBackup(sample, "correct horse battery staple");
    expect(text).not.toContain("calc.angle");
    expect(text).not.toContain("careers.workspace");
    expect(inspectBackup(text).encrypted).toBe(true);
    expect(await readBackup(text, "correct horse battery staple")).toEqual(sample);
  });

  it("asks for a passphrase, and rejects a wrong one or a tampered file", async () => {
    const text = await createBackup(sample, "secret");
    await expect(readBackup(text)).rejects.toMatchObject({ code: "needs-passphrase" });
    await expect(readBackup(text, "Secret")).rejects.toMatchObject({ code: "wrong-passphrase" });
    const env = JSON.parse(text);
    const bytes = atob(env.crypto.ciphertext);
    env.crypto.ciphertext = btoa(String.fromCharCode(bytes.charCodeAt(0) ^ 1) + bytes.slice(1));
    await expect(readBackup(JSON.stringify(env), "secret")).rejects.toMatchObject({ code: "wrong-passphrase" });
  });

  it("rejects files that are not backups, newer versions and damaged data", async () => {
    await expect(readBackup("not json")).rejects.toBeInstanceOf(BackupError);
    await expect(readBackup('{"format":"other"}')).rejects.toMatchObject({ code: "not-backup" });
    await expect(readBackup('{"format":"platform-backup","version":99,"encrypted":false}')).rejects.toMatchObject({ code: "newer-version" });
    await expect(readBackup('{"format":"platform-backup","version":1,"encrypted":false,"data":{"localStorage":[],"kv":{}}}')).rejects.toMatchObject({ code: "corrupt" });
  });

  it("refuses non-string localStorage values instead of silently dropping data", async () => {
    const text = JSON.stringify({ format: "platform-backup", version: 1, createdAt: "", encrypted: false, data: { localStorage: { a: "1", b: 2 }, kv: {} } });
    await expect(readBackup(text)).rejects.toMatchObject({ code: "corrupt" });
  });

  it("rejects unsupported versions and bounded invalid encryption before deriving a key", async () => {
    const plain = JSON.parse(await createBackup(sample));
    for (const version of [-1, 0, 0.5]) {
      await expect(readBackup(JSON.stringify({ ...plain, version }))).rejects.toMatchObject({ code: "unsupported-version" });
    }
    const encrypted = JSON.parse(await createBackup(sample, "bounded-test"));
    for (const iterations of [0, 2.5, 100_000_000]) {
      expect(() => inspectBackup(JSON.stringify({ ...encrypted, crypto: { ...encrypted.crypto, iterations } }))).toThrow(BackupError);
    }
    await expect(readBackup(JSON.stringify({ ...plain, data: { localStorage: {}, kv: { [RESTORE_JOURNAL_KEY]: {} } } }))).rejects.toMatchObject({ code: "corrupt" });
  });
});

describe("collect and restore", () => {
  it("aborts an IndexedDB replacement without losing existing entries", async () => {
    const kv = await openKV("atomic-restore", new IDBFactory());
    await kv.set("keep", { private: "existing" });
    await expect(kv.replace([["new", 1], ["not-cloneable", () => {}]])).rejects.toBeDefined();
    expect(await kv.entries()).toEqual([["keep", { private: "existing" }]]);
    kv.close();
  });

  it("rolls back preferences if a database replacement fails", async () => {
    const kv = memoryKV(), ls = new MemoryStorage();
    await kv.set("existing", "workspace"); ls.setItem("theme", "old");
    const failing = { ...kv, replace: async () => { throw new Error("quota"); } };
    await expect(restoreSiteData(sample, failing, ls)).rejects.toThrow("quota");
    expect(await kv.entries()).toEqual([["existing", "workspace"]]);
    expect([...Array(ls.length)].map((_, i) => [ls.key(i), ls.getItem(ls.key(i)!)] )).toEqual([["theme", "old"]]);
  });

  it("keeps both stores when writing imported preferences exceeds quota", async () => {
    class QuotaStorage extends MemoryStorage {
      override setItem(k: string, v: string) { if (k === "new") throw new DOMException("Full", "QuotaExceededError"); super.setItem(k, v); }
    }
    const ls = new QuotaStorage(), kv = memoryKV();
    ls.setItem("old", "safe"); await kv.set("old", "workspace");
    await expect(restoreSiteData({ localStorage: { new: "large" }, kv: { new: "workspace" } }, kv, ls)).rejects.toMatchObject({ name: "QuotaExceededError" });
    expect(ls.getItem("old")).toBe("safe"); expect(ls.getItem("new")).toBeNull();
    expect(await kv.entries()).toEqual([["old", "workspace"]]);
  });

  it("recovers preferences after interruption before the atomic database commit", async () => {
    const kv = memoryKV(), ls = new MemoryStorage();
    await kv.set("existing", "workspace");
    await kv.set(RESTORE_JOURNAL_KEY, { version: 1, previousLocal: { old: "safe" } });
    ls.setItem("partly-imported", "new");
    expect(await recoverInterruptedRestore(kv, ls)).toBe(true);
    expect(ls.getItem("old")).toBe("safe"); expect(ls.getItem("partly-imported")).toBeNull();
    expect(await kv.entries()).toEqual([["existing", "workspace"]]);
    expect(await recoverInterruptedRestore(kv, ls)).toBe(false);
  });

  it("validates before replacing either store", async () => {
    const kv = memoryKV(), ls = new MemoryStorage();
    ls.setItem("old", "safe"); await kv.set("old", "workspace");
    await expect(restoreSiteData({ localStorage: { bad: 2 }, kv: {} } as unknown as BackupData, kv, ls)).rejects.toBeInstanceOf(BackupError);
    expect(ls.getItem("old")).toBe("safe"); expect(await kv.entries()).toEqual([["old", "workspace"]]);
  });
  it("collects everything and restores it, replacing what was there", async () => {
    const ls = new MemoryStorage();
    const kv = memoryKV();
    ls.setItem("calc.angle", "rad");
    await kv.set("careers.workspace", "W");
    const data = await collectSiteData(kv, ls);
    expect(data).toEqual({ localStorage: { "calc.angle": "rad" }, kv: { "careers.workspace": "W" } });

    ls.setItem("stale", "x");
    await kv.set("stale", 1);
    await restoreSiteData(data, kv, ls);
    expect(ls.getItem("stale")).toBeNull();
    expect(await kv.get("stale")).toBeUndefined();
    expect(ls.getItem("calc.angle")).toBe("rad");
    expect(await kv.get("careers.workspace")).toBe("W");
  });
});
