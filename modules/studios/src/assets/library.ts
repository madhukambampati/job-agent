/**
 * Shared local asset library for the Design Studio, Photo Studio and Collage Maker.
 * Images live in memory for this visit by default. Only after the user ticks "Keep my asset library
 * on this device" are they written to this browser's IndexedDB; unticking deletes them.
 * Nothing is uploaded.
 */
import { useSyncExternalStore } from "react";
import { deviceConsent, getKV } from "@platform/storage";

export interface Asset {
  id: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  addedAt: string;
}

export const ASSET_KEY = "studio.assets";
export const REMEMBER_KEY = "studio.assets.remember";
export const MAX_ASSETS = 60;
/** Total size of all data URLs kept (about 150 MB of text). */
export const MAX_TOTAL_CHARS = 150 * 1024 * 1024;

interface State { assets: Asset[]; remember: boolean; persistent: boolean; loaded: boolean; error: string; /** True once the current library is written to this device. */ saved: boolean; /** True after unticking, once the saved copy is gone. */ cleared: boolean }

const consent = deviceConsent(REMEMBER_KEY, "1", () => {
  if (state.remember) set({ remember: false, loaded: true, saved: false, error: "", cleared: false });
});

let state: State = { assets: [], remember: consent.read(), persistent: true, loaded: false, error: "", saved: false, cleared: false };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const set = (patch: Partial<State>) => { state = { ...state, ...patch }; emit(); };

let loading: Promise<void> | null = null;
/** Loads saved assets once, if the user chose to keep them. */
export function ensureLoaded(): Promise<void> {
  if (state.loaded || !state.remember) { if (!state.loaded) set({ loaded: true }); return Promise.resolve(); }
  const revision = consent.revision;
  loading ??= (async () => {
    try {
      const kv = await getKV();
      if (!consent.active(revision)) return;
      const saved = (await kv.get<Asset[]>(ASSET_KEY)) ?? [];
      if (!consent.active(revision)) return;
      const valid = Array.isArray(saved) ? saved.filter(isAsset) : [];
      const ids = new Set(state.assets.map((a) => a.id));
      set({ assets: [...state.assets, ...valid.filter((a) => !ids.has(a.id))], persistent: kv.persistent, loaded: true, saved: kv.persistent });
    } catch {
      if (consent.active(revision)) set({ loaded: true, error: "Saved assets couldn't be read." });
    }
  })();
  return loading;
}

function isAsset(a: unknown): a is Asset {
  const o = a as Asset;
  return !!o && typeof o.id === "string" && typeof o.name === "string" && typeof o.dataUrl === "string" && /^data:image\/(png|jpeg|webp|gif);base64,/.test(o.dataUrl) && Number.isFinite(o.width) && Number.isFinite(o.height);
}

async function persist(): Promise<void> {
  if (!state.remember) return;
  const revision = consent.revision;
  set({ saved: false });
  try {
    const kv = await getKV();
    if (!consent.active(revision)) return;
    const snapshot = state.assets;
    await kv.set(ASSET_KEY, snapshot);
    if (consent.active(revision) && state.assets === snapshot) set({ persistent: kv.persistent, saved: kv.persistent, error: "" });
  } catch {
    if (!consent.active(revision)) return;
    set({ error: "The asset library couldn't be saved (the browser's storage may be full). Your images are still here for this visit." });
  }
}

export function totalChars(assets = state.assets): number {
  return assets.reduce((s, a) => s + a.dataUrl.length, 0);
}

export function addAsset(a: Omit<Asset, "id" | "addedAt">): Asset {
  if (state.assets.length >= MAX_ASSETS) throw new Error(`The library holds up to ${MAX_ASSETS} images. Remove some first.`);
  if (totalChars() + a.dataUrl.length > MAX_TOTAL_CHARS) throw new Error("The library is full (about 110 MB of images). Remove some first.");
  const asset: Asset = { ...a, id: `asset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, addedAt: new Date().toISOString() };
  set({ assets: [asset, ...state.assets], error: "" });
  void persist();
  return asset;
}

export function removeAsset(id: string): void {
  set({ assets: state.assets.filter((a) => a.id !== id) });
  void persist();
}

export function renameAsset(id: string, name: string): void {
  set({ assets: state.assets.map((a) => (a.id === id ? { ...a, name: name.slice(0, 100) } : a)) });
  void persist();
}

/** A second copy placed next to the original, e.g. to edit one and keep the other. */
export function duplicateAsset(id: string): Asset | null {
  const a = state.assets.find((x) => x.id === id);
  if (!a) return null;
  const copy = addAsset({ name: `${a.name.replace(/(\.[a-z0-9]+)?$/i, " (copy)$1")}`.slice(0, 100), dataUrl: a.dataUrl, width: a.width, height: a.height });
  // addAsset puts it first; move it right after the original.
  const rest = state.assets.filter((x) => x.id !== copy.id);
  const at = rest.findIndex((x) => x.id === id);
  set({ assets: [...rest.slice(0, at + 1), copy, ...rest.slice(at + 1)] });
  void persist();
  return copy;
}

/** Assets whose name contains every word of the query (case and accents ignored). */
export function searchAssets(assets: Asset[], query: string): Asset[] {
  const fold = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  const words = fold(query).split(/\s+/).filter(Boolean);
  return words.length ? assets.filter((a) => words.every((w) => fold(a.name).includes(w))) : assets;
}

export async function clearAssets(): Promise<void> {
  set({ assets: [] });
  if (!state.remember) return;
  const revision = consent.revision;
  try { const kv = await getKV(); if (consent.active(revision)) await kv.del(ASSET_KEY); } catch { /* nothing saved */ }
}

/** Turning this off deletes the saved copy; the images stay in memory for this visit. */
export async function setRemember(on: boolean): Promise<void> {
  consent.write(on);
  const revision = consent.revision;
  set({ remember: on, error: "", saved: false, cleared: false });
  if (on) {
    await ensureLoaded();
    if (consent.active(revision)) await persist();
  } else {
    try {
      const kv = await getKV();
      if (revision !== consent.revision || consent.read()) return;
      await kv.del(ASSET_KEY);
    } catch { /* nothing saved */ }
    if (revision === consent.revision) set({ cleared: true });
  }
}

function subscribe(l: () => void) {
  if (state.remember) consent.active(consent.revision);
  listeners.add(l);
  return () => { listeners.delete(l); };
}
const snapshot = () => state;

export function useAssets(): State {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
