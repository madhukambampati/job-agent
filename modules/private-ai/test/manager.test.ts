import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { detect, memoryWarning, unsupportedReason } from "../src/capability";
import { CACHE_NAME, filesFor, formatBytes, install, isInstalled, ModelError, packBytes, readFile, remove, removeAll, status, type Env } from "../src/manager";
import { MANIFEST } from "../src/manifest";
import { OCR_ENGINE, OCR_LANGS, PACKS, type ModelPack } from "../src/models";
import { SOURCES } from "../src/sources";

/** Cache Storage in memory: enough of the API for the manager. */
function memoryCaches() {
  const stores = new Map<string, Map<string, Response>>();
  const open = async (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name)!;
    return {
      match: async (url: string) => m.get(url)?.clone(),
      put: async (url: string, r: Response) => void m.set(url, r),
      delete: async (url: string) => m.delete(url),
    } as unknown as Cache;
  };
  return { stores, caches: { open, delete: async (n: string) => stores.delete(n) } as unknown as CacheStorage };
}

const bytesOf = (n: number, seed = 1) => Uint8Array.from({ length: n }, (_, i) => (i * 31 + seed) & 255);
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

function fakePack(sizes: number[]): { pack: ModelPack; data: Map<string, Uint8Array> } {
  const data = new Map<string, Uint8Array>();
  const files = sizes.map((n, i) => {
    const b = bytesOf(n, i + 1);
    const p = `test/file-${i}.bin`;
    data.set(`/models/${p}`, b);
    return { path: p, bytes: n, sha256: sha(b) };
  });
  return { pack: { id: "test", name: "Test pack", purpose: "Testing", licence: "MIT", source: "test", files }, data };
}

function env(data: Map<string, Uint8Array>, o: { tamper?: string; quota?: number; chunk?: number } = {}) {
  const mc = memoryCaches();
  const calls: string[] = [];
  const e: Env = {
    base: "/",
    caches: mc.caches,
    subtle: globalThis.crypto.subtle,
    fetch: (async (url: string, init?: RequestInit) => {
      calls.push(url);
      const b = data.get(url);
      if (!b) return new Response("missing", { status: 404 });
      const body = url === o.tamper ? b.map((x, i) => (i === 0 ? x ^ 1 : x)) : b;
      const chunk = o.chunk ?? 1000;
      let at = 0;
      return new Response(new ReadableStream({
        pull(c) {
          if (init?.signal?.aborted) return c.error(new DOMException("Aborted", "AbortError"));
          if (at >= body.length) return c.close();
          c.enqueue(body.slice(at, at + chunk));
          at += chunk;
        },
      }));
    }) as typeof fetch,
    ...(o.quota !== undefined ? { estimate: async () => ({ quota: o.quota, usage: 0 }) } : {}),
  };
  return { e, calls, mc };
}

const caps = { simd: true };

describe("model manager", () => {
  it("downloads, checks and stores every file, reporting progress", async () => {
    const { pack, data } = fakePack([2500, 1200]);
    const { e } = env(data);
    const seen: number[] = [];
    expect(await isInstalled(e, pack, caps)).toBe(false);
    await install(e, pack, caps, { onProgress: (p) => { seen.push(p.done); expect(p.total).toBe(3700); } });
    expect(await isInstalled(e, pack, caps)).toBe(true);
    expect(seen.at(-1)).toBe(3700);
    expect(await readFile(e, pack.files[1]!)).toEqual(data.get("/models/test/file-1.bin"));
  });

  it("refuses a file whose SHA-256 differs and keeps nothing of it", async () => {
    const { pack, data } = fakePack([500]);
    const { e } = env(data, { tamper: "/models/test/file-0.bin" });
    await expect(install(e, pack, caps)).rejects.toMatchObject({ code: "integrity" });
    expect(await isInstalled(e, pack, caps)).toBe(false);
  });

  it("refuses a file of the wrong size", async () => {
    const { pack, data } = fakePack([500]);
    data.set("/models/test/file-0.bin", bytesOf(400, 1));
    const { e } = env(data);
    await expect(install(e, pack, caps)).rejects.toThrow(/incomplete/);
    data.set("/models/test/file-0.bin", bytesOf(600, 1));
    await expect(install(env(data).e, pack, caps)).rejects.toThrow(/larger than expected/);
  });

  it("stops when cancelled, keeps finished files and resumes from there", async () => {
    const { pack, data } = fakePack([300, 300]);
    const { e, calls } = env(data, { chunk: 100 });
    const ctrl = new AbortController();
    await expect(install(e, pack, caps, { signal: ctrl.signal, onProgress: (p) => { if (p.done >= 400) ctrl.abort(); } })).rejects.toMatchObject({ code: "cancelled" });
    expect(await isInstalled(e, pack, caps)).toBe(false);
    await install(e, pack, caps);
    expect(await isInstalled(e, pack, caps)).toBe(true);
    expect(calls.filter((c) => c.endsWith("file-0.bin"))).toHaveLength(1);
  });

  it("checks free space before downloading", async () => {
    const { pack, data } = fakePack([1000]);
    const { e, calls } = env(data, { quota: 1100 });
    await expect(install(e, pack, caps)).rejects.toMatchObject({ code: "space" });
    expect(calls).toHaveLength(0);
  });

  it("reports network errors in plain words", async () => {
    const { pack } = fakePack([10]);
    await expect(install(env(new Map()).e, pack, caps)).rejects.toThrow(/answered 404/);
  });

  it("rejects and deletes a stored copy that was damaged later", async () => {
    const { pack, data } = fakePack([200]);
    const { e, mc } = env(data);
    await install(e, pack, caps);
    mc.stores.get(CACHE_NAME)!.set("/models/test/file-0.bin", new Response(bytesOf(200, 9)));
    await expect(readFile(e, pack.files[0]!)).rejects.toBeInstanceOf(ModelError);
    expect(await isInstalled(e, pack, caps)).toBe(false);
  });

  it("removes one pack, or everything", async () => {
    const a = fakePack([100]);
    const { e } = env(a.data);
    await install(e, a.pack, caps);
    await remove(e, a.pack);
    expect(await isInstalled(e, a.pack, caps)).toBe(false);
    await install(e, a.pack, caps);
    await removeAll(e);
    expect(await isInstalled(e, a.pack, caps)).toBe(false);
  });

  it("lists each pack's stored and total size", async () => {
    const { pack, data } = fakePack([100, 50]);
    const { e } = env(data);
    await install(e, { ...pack, files: [pack.files[0]!] }, caps);
    const [s] = await status(e, caps, [pack]);
    expect(s).toMatchObject({ installed: false, stored: 100, size: 150 });
  });

  it("downloads only the engine build the device can run", () => {
    expect(filesFor(OCR_ENGINE, { simd: true }).map((f) => f.path)).toEqual(["ocr/tesseract-worker-7.0.0.min.js", "ocr/tesseract-core-simd-lstm-7.0.0.wasm.js"]);
    expect(filesFor(OCR_ENGINE, { simd: false }).map((f) => f.path)).toEqual(["ocr/tesseract-worker-7.0.0.min.js", "ocr/tesseract-core-lstm-7.0.0.wasm.js"]);
    expect(packBytes(OCR_ENGINE, { simd: true })).toBeLessThan(5 * 1024 * 1024);
  });

  it("formats sizes", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(4)).toBe("4 B");
    expect(formatBytes(2048)).toBe("2 KB");
    expect(formatBytes(3.5 * 1024 * 1024)).toBe("3.5 MB");
  });
});

describe("model catalogue", () => {
  it("pins every served file to the bytes in its npm package", () => {
    const req = createRequire(path.resolve(__dirname, "../package.json"));
    for (const s of SOURCES) {
      const b = readFileSync(path.join(path.dirname(req.resolve(`${s.pkg}/package.json`)), s.file));
      expect(MANIFEST[s.path], s.path).toEqual({ bytes: b.length, sha256: sha(b) });
    }
  });

  it("names a licence and source for every pack, and every language", () => {
    for (const p of PACKS) {
      expect(p.licence).toMatch(/Apache-2\.0|MIT/);
      expect(p.source).toMatch(/npm/);
      expect(p.files.length).toBeGreaterThan(0);
    }
    expect(Object.keys(OCR_LANGS)).toEqual(["eng", "hin", "tel"]);
  });
});

describe("capability checks", () => {
  it("finds WebAssembly and SIMD in this runtime", () => {
    const c = detect();
    expect(c.wasm).toBe(true);
    expect(c.simd).toBe(true);
  });

  it("explains what is missing", () => {
    const ok = { wasm: true, simd: true, workers: true, storage: true, memoryGb: 8 };
    expect(unsupportedReason(ok)).toBeNull();
    expect(unsupportedReason({ ...ok, wasm: false })).toMatch(/WebAssembly/);
    expect(unsupportedReason({ ...ok, storage: false })).toMatch(/store/);
    expect(memoryWarning({ ...ok, memoryGb: 1 }, 2)).toMatch(/1 GB/);
    expect(memoryWarning({ ...ok, memoryGb: null }, 2)).toBeNull();
  });
});
