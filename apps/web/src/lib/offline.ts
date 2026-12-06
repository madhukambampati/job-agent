import { useEffect, useState } from "react";

/** Offline copy status reported by the service worker (public/sw.js is generated at build). */
export type OfflineStatus = { supported: boolean; cached: number; total: number; saveData: boolean };

const listeners = new Set<(s: OfflineStatus) => void>();
let current: OfflineStatus = { supported: false, cached: 0, total: 0, saveData: false };
const emit = (p: Partial<OfflineStatus>) => { current = { ...current, ...p }; listeners.forEach((l) => l(current)); };

const saveData = () => Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);

async function post(type: "fill" | "status") {
  const reg = await navigator.serviceWorker.ready;
  reg.active?.postMessage({ type });
}

/** Registers the worker in production builds. Downloads the rest of the app unless Save-Data is on. */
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
    if (e.data?.type === "status") emit({ cached: e.data.cached, total: e.data.total });
  });
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).then(() => post(saveData() ? "status" : "fill")).catch(() => emit({ supported: false }));
  });
}

/** Asks the worker to download every remaining file now (Settings button). */
export const downloadForOffline = () => void post("fill");

export function useOfflineStatus() {
  const [s, setS] = useState(current);
  useEffect(() => {
    listeners.add(setS);
    if (current.supported) void post("status");
    return () => { listeners.delete(setS); };
  }, []);
  return s;
}
