import { useEffect, useState } from "react";

/** Offline copy status reported by the service worker (public/sw.js is generated at build). */
export type OfflineStatus = { bytes: number; downloading: boolean; supported: boolean; cached: number; total: number; saveData: boolean };

const listeners = new Set<(s: OfflineStatus) => void>();
let current: OfflineStatus = { bytes: 0, downloading: false, supported: false, cached: 0, total: 0, saveData: false };
const emit = (p: Partial<OfflineStatus>) => { current = { ...current, ...p }; listeners.forEach((l) => l(current)); };

const saveData = () => Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);

async function post(type: "fill" | "status" | "cancel" | "warm") {
  const reg = await navigator.serviceWorker.ready;
  // Warm only already requested, same-origin built assets from before the worker took control.
  const urls = type === "warm" ? performance.getEntriesByType("resource").map(r => new URL(r.name, location.href))
    .filter(u => u.origin === location.origin && !u.search && u.pathname.startsWith(import.meta.env.BASE_URL + "assets/"))
    .map(u => u.pathname) : undefined;
  reg.active?.postMessage({ type, urls });
}

/** Registers the worker in production builds. The full offline pack requires a user action. */
export function registerOffline() {
  if (!import.meta.env.PROD) return;
  try {
    // Throws in sandboxed frames (no allow-same-origin), where offline support doesn't apply.
    if (!("serviceWorker" in navigator) || !navigator.serviceWorker) return;
  } catch {
    return;
  }
  emit({ supported: true, saveData: saveData() });
  navigator.serviceWorker.addEventListener("message", (e: MessageEvent) => {
    if (e.data?.type === "status") emit({ cached: e.data.cached, total: e.data.total, bytes: e.data.bytes || 0, downloading: !!e.data.downloading });
  });
  const register = () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).then(() => post(saveData() ? "status" : "warm")).catch(() => emit({ supported: false }));
  };
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}

/** Keeps files that arrived after the first load, which the worker may not have seen, for offline use. */
export const keepForOffline = () => { if (current.supported && !saveData()) void post("warm"); };

/** Asks the worker to download every remaining file now (Settings button). */
export const downloadForOffline = () => { emit({ downloading: true }); void post("fill"); };
export const stopOfflineDownload = () => void post("cancel");

export function useOfflineStatus() {
  const [s, setS] = useState(current);
  useEffect(() => {
    listeners.add(setS);
    if (current.supported) void post("status");
    return () => { listeners.delete(setS); };
  }, []);
  return s;
}
