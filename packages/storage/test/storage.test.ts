import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import {
  BackupError, collectSiteData, createBackup, deleteKV, inspectBackup, memoryKV, openKV, readBackup, restoreSiteData, type BackupData,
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

  it("drops non-string localStorage values", async () => {
    const text = JSON.stringify({ format: "platform-backup", version: 1, createdAt: "", encrypted: false, data: { localStorage: { a: "1", b: 2 }, kv: {} } });
    expect((await readBackup(text)).localStorage).toEqual({ a: "1" });
  });
});

describe("collect and restore", () => {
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
