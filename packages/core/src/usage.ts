/**
 * Favourite and recently used tools. Favourites are kept on this device because starring a tool
 * is an explicit choice. Recently used tools are kept only for this tab (sessionStorage) unless
 * the user turns on "Remember recently used tools", so a shared computer doesn't show what the
 * last person opened. Only tool ids are stored, never file names or contents.
 */

export const FAVOURITES_KEY = "site.favourites";
export const RECENT_KEY = "site.recent";
export const RECENT_REMEMBER_KEY = "site.recent.remember";
export const MAX_RECENT = 12;
export const MAX_FAVOURITES = 60;

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
interface Stores { local: Store | null; session: Store | null }

const browserStores = (): Stores => {
  const safe = (f: () => Storage): Store | null => { try { return f(); } catch { return null; } };
  return { local: typeof localStorage === "undefined" ? null : safe(() => localStorage), session: typeof sessionStorage === "undefined" ? null : safe(() => sessionStorage) };
};

let stores: Stores | null = null;
const s = () => (stores ??= browserStores());
/** For tests. */
export function setUsageStores(next: Stores | null): void { stores = next; version++; emit(); }

const listeners = new Set<() => void>();
let version = 0;
const emit = () => { version++; listeners.forEach((l) => l()); };
export const subscribeUsage = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };
/** Changes whenever favourites or recents change (for useSyncExternalStore). */
export const usageVersion = () => version;

function readList(st: Store | null, key: string): string[] {
  try {
    const v = JSON.parse(st?.getItem(key) ?? "[]") as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch { return []; }
}
function writeList(st: Store | null, key: string, list: string[]): void {
  try { if (list.length) st?.setItem(key, JSON.stringify(list)); else st?.removeItem(key); } catch { /* storage full or blocked */ }
}

export const favourites = (): string[] => readList(s().local, FAVOURITES_KEY);
export const isFavourite = (id: string) => favourites().includes(id);
export function toggleFavourite(id: string): boolean {
  const list = favourites();
  const on = !list.includes(id);
  writeList(s().local, FAVOURITES_KEY, on ? [id, ...list].slice(0, MAX_FAVOURITES) : list.filter((x) => x !== id));
  emit();
  return on;
}

export const rememberRecent = (): boolean => { try { return s().local?.getItem(RECENT_REMEMBER_KEY) === "1"; } catch { return false; } };
const recentStore = () => (rememberRecent() ? s().local : s().session);
export const recentTools = (): string[] => readList(recentStore(), RECENT_KEY);

export function recordToolUse(id: string): void {
  writeList(recentStore(), RECENT_KEY, [id, ...recentTools().filter((x) => x !== id)].slice(0, MAX_RECENT));
  emit();
}

/** Turning remembering on moves this tab's list to the device; turning it off deletes the device copy. */
export function setRememberRecent(on: boolean): void {
  const list = recentTools();
  try {
    if (on) { s().local?.setItem(RECENT_REMEMBER_KEY, "1"); writeList(s().local, RECENT_KEY, list); }
    else { s().local?.removeItem(RECENT_REMEMBER_KEY); s().local?.removeItem(RECENT_KEY); writeList(s().session, RECENT_KEY, list); }
  } catch { /* storage blocked */ }
  emit();
}

export function clearRecent(): void {
  try { s().local?.removeItem(RECENT_KEY); s().session?.removeItem(RECENT_KEY); } catch { /* blocked */ }
  emit();
}

export function removeRecent(id: string): void {
  writeList(recentStore(), RECENT_KEY, recentTools().filter(tool => tool !== id));
  emit();
}
