/**
 * Model manager for the Private AI tools. Models are files served by this site under /models/
 * (never another site). They are downloaded only after the user approves, checked against the
 * SHA-256 pinned in src/manifest.ts, and kept in one Cache Storage bucket that the user can
 * inspect and empty. Every function takes its browser pieces (fetch, caches, crypto) as
 * arguments so it can be tested without a browser.
 */
import { PACKS, type ModelFile, type ModelPack } from "./models";
import type { Capabilities } from "./capability";

export const CACHE_NAME = "private-ai-models-v1";

export class ModelError extends Error {
  constructor(public readonly code: "integrity" | "network" | "space" | "unsupported" | "cancelled" | "missing", message: string) {
    super(message);
    this.name = "ModelError";
  }
}

export interface Env {
  fetch: typeof fetch;
  caches: CacheStorage;
  subtle: SubtleCrypto;
  /** Site base path, ending in "/". */
  base: string;
  /** Free space the browser reports, if it does. */
  estimate?: () => Promise<{ quota?: number; usage?: number }>;
}

export function browserEnv(): Env {
  const base = (import.meta.env?.BASE_URL ?? "/").replace(/\/?$/, "/");
  return {
    fetch: (input, init) => fetch(input, init),
    caches: globalThis.caches,
    subtle: globalThis.crypto.subtle,
    base,
    estimate: navigator.storage?.estimate ? () => navigator.storage.estimate() : undefined,
  };
}

export const fileUrl = (env: Pick<Env, "base">, f: ModelFile) => `${env.base}models/${f.path}`;

/** The files of a pack this device needs (only one build of an engine: with or without SIMD). */
export function filesFor(pack: ModelPack, caps: Pick<Capabilities, "simd">): ModelFile[] {
  return pack.files.filter((f) => !f.variant || (f.variant === "simd") === caps.simd);
}

export const packBytes = (pack: ModelPack, caps: Pick<Capabilities, "simd">) => filesFor(pack, caps).reduce((n, f) => n + f.bytes, 0);

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export async function sha256Hex(subtle: SubtleCrypto, bytes: Uint8Array): Promise<string> {
  const d = new Uint8Array(await subtle.digest("SHA-256", bytes as BufferSource));
  return Array.from(d, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Which of the pack's files are already stored. */
export async function missingFiles(env: Env, pack: ModelPack, caps: Pick<Capabilities, "simd">): Promise<ModelFile[]> {
  const c = await env.caches.open(CACHE_NAME);
  const out: ModelFile[] = [];
  for (const f of filesFor(pack, caps)) if (!(await c.match(fileUrl(env, f)))) out.push(f);
  return out;
}

export async function isInstalled(env: Env, pack: ModelPack, caps: Pick<Capabilities, "simd">): Promise<boolean> {
  return (await missingFiles(env, pack, caps)).length === 0;
}

export interface Progress {
  /** Bytes received so far, across the whole download. */
  done: number;
  total: number;
  file: string;
}

/**
 * Downloads the pack's missing files, checks each one's size and SHA-256, and stores it.
 * A file that fails the check is not stored. Cancelling (the signal) stops at once; files
 * already finished stay stored, so a later download resumes from there.
 */
export async function install(env: Env, pack: ModelPack, caps: Pick<Capabilities, "simd">, o: { signal?: AbortSignal; onProgress?: (p: Progress) => void } = {}): Promise<void> {
  const todo = await missingFiles(env, pack, caps);
  const total = todo.reduce((n, f) => n + f.bytes, 0);
  if (!total) return;
  if (env.estimate) {
    const { quota, usage } = await env.estimate().catch(() => ({ quota: undefined, usage: undefined }));
    if (quota !== undefined && usage !== undefined && quota - usage < total * 1.2) {
      throw new ModelError("space", `This browser has about ${formatBytes(Math.max(0, quota - usage))} of storage free for this site, and the download needs ${formatBytes(total)}. Remove other models or free up space, then try again.`);
    }
  }
  const c = await env.caches.open(CACHE_NAME);
  let done = 0;
  for (const f of todo) {
    if (o.signal?.aborted) throw new ModelError("cancelled", "Download cancelled.");
    const url = fileUrl(env, f);
    let res: Response;
    try {
      res = await env.fetch(url, { signal: o.signal });
    } catch (e) {
      if (o.signal?.aborted) throw new ModelError("cancelled", "Download cancelled.");
      throw new ModelError("network", `Couldn't download ${f.path}: ${e instanceof Error ? e.message : String(e)}. Check the connection and try again.`);
    }
    if (!res.ok || !res.body) throw new ModelError("network", `Couldn't download ${f.path} (the site answered ${res.status}).`);
    const bytes = new Uint8Array(f.bytes);
    let at = 0;
    const reader = res.body.getReader();
    try {
      for (;;) {
        const { done: end, value } = await reader.read();
        if (end) break;
        if (at + value.length > f.bytes) throw new ModelError("integrity", `${f.path} is larger than expected, so it was not kept.`);
        bytes.set(value, at);
        at += value.length;
        done += value.length;
        o.onProgress?.({ done, total, file: f.path });
      }
    } catch (e) {
      if (o.signal?.aborted) throw new ModelError("cancelled", "Download cancelled.");
      if (e instanceof ModelError) throw e;
      throw new ModelError("network", `The download of ${f.path} was interrupted. Try again.`);
    }
    if (at !== f.bytes) throw new ModelError("integrity", `${f.path} arrived incomplete (${at} of ${f.bytes} bytes), so it was not kept.`);
    if ((await sha256Hex(env.subtle, bytes)) !== f.sha256) throw new ModelError("integrity", `${f.path} failed its integrity check (SHA-256), so it was not kept.`);
    await c.put(url, new Response(bytes, { headers: { "Content-Type": "application/octet-stream", "Content-Length": String(f.bytes) } }));
  }
}

/** Reads a stored file and checks it again, so a damaged copy is never used. */
export async function readFile(env: Env, f: ModelFile): Promise<Uint8Array> {
  const c = await env.caches.open(CACHE_NAME);
  const hit = await c.match(fileUrl(env, f));
  if (!hit) throw new ModelError("missing", `${f.path} isn't downloaded.`);
  const bytes = new Uint8Array(await hit.arrayBuffer());
  if (bytes.length !== f.bytes || (await sha256Hex(env.subtle, bytes)) !== f.sha256) {
    await c.delete(fileUrl(env, f));
    throw new ModelError("integrity", `The stored copy of ${f.path} is damaged and was removed. Download it again.`);
  }
  return bytes;
}

/** Removes a pack's files, except those another installed pack still needs. */
export async function remove(env: Env, pack: ModelPack, keep: ModelPack[] = []): Promise<void> {
  const c = await env.caches.open(CACHE_NAME);
  const shared = new Set(keep.filter((p) => p.id !== pack.id).flatMap((p) => p.files.map((f) => f.path)));
  for (const f of pack.files) if (!shared.has(f.path)) await c.delete(fileUrl(env, f));
}

/** Deletes every stored model. */
export async function removeAll(env: Env): Promise<void> {
  await env.caches.delete(CACHE_NAME);
}

export interface PackStatus {
  pack: ModelPack;
  installed: boolean;
  /** Bytes of this pack's files that are stored. */
  stored: number;
  /** Bytes this device would download for the whole pack. */
  size: number;
}

export async function status(env: Env, caps: Pick<Capabilities, "simd">, packs: ModelPack[] = PACKS): Promise<PackStatus[]> {
  const out: PackStatus[] = [];
  for (const pack of packs) {
    const missing = new Set((await missingFiles(env, pack, caps)).map((f) => f.path));
    const files = filesFor(pack, caps);
    out.push({ pack, installed: missing.size === 0, stored: files.filter((f) => !missing.has(f.path)).reduce((n, f) => n + f.bytes, 0), size: packBytes(pack, caps) });
  }
  return out;
}
