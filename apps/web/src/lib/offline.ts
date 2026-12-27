import { useEffect, useState } from "react";

/** Offline copy status reported by the service worker (public/sw.js is generated at build). */
export type OfflineStatus = { bytes: number; downloading: boolean; supported: boolean; cached: number; total: number; saveData: boolean };

const listeners = new Set<(s: OfflineStatus) => void>();
let current: OfflineStatus = { bytes: 0, downloading: false, supported: false, cached: 0, total: 0, saveData: false };
const emit = (p: Partial<OfflineStatus>) => { current = { ...current, ...p }; listeners.forEach((l) => l(current)); };

const saveData = () => Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);
// CSS background images may be missing from Resource Timing when the worker
// takes control. Keep explicit dependencies of visited pages for that first warm.
const pageAssets = new Set<string>();

async function post(type: "fill" | "status" | "cancel" | "warm") {
  const reg = await navigator.serviceWorker.ready;
  // Warm only already requested, same-origin built assets from before the worker took control.
  const urls = type === "warm" ? [...pageAssets, ...performance.getEntriesByType("resource").map(r => r.name)]
    .map(name => new URL(name, location.href))
    .filter(u => u.origin === location.origin && !u.search && u.pathname.startsWith(import.meta.env.BASE_URL + "assets/"))
    .map(u => u.pathname) : undefined;
  // A tab navigating during activation can miss the worker's initial claim.
  reg.active?.postMessage({ type, urls, claim: !navigator.serviceWorker.controller });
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
  // The existing controller already handles navigation and browser-managed
  // updates. Avoid a second registration request on every page.
  if (navigator.serviceWorker.controller) {
    // If a release takes over this tab, the outgoing worker may have saved
    // these resources only in the cache that activation just retired.
    const refresh = () => void post(saveData() || !navigator.onLine ? "status" : "warm");
    navigator.serviceWorker.addEventListener("controllerchange", refresh);
    refresh();
    return;
  }
  // Cold visits often pass through several pages in quick succession. Give
  // the first real page a chance to settle before requesting sw.js. WebKit
  // reports a registration interrupted by another navigation as a page error.
  let timer: number | undefined;
  let frame: number | undefined;
  let generation = 0;
  const scheme = window.matchMedia("(prefers-color-scheme: dark)");
  let leaving: BeforeUnloadEvent | undefined;
  const leave = (event: BeforeUnloadEvent) => { leaving = event; };
  const hide = () => {
    generation++;
    window.clearTimeout(timer);
    if (frame !== undefined) window.cancelAnimationFrame(frame);
  };
  const afterPaint = () => {
    // A timer can expire while WebKit is busy rendering. Allow a full
    // paint so pending media and page changes can cancel this request.
    frame = window.requestAnimationFrame(() => {
      frame = window.requestAnimationFrame(register);
    });
  };
  const schedule = (change?: MediaQueryListEvent) => {
    hide();
    frame = window.requestAnimationFrame(() => {
      // An OS appearance transition can span several paints on a busy
      // device. Only this transition gets a second settling interval.
      timer = window.setTimeout(afterPaint, change ? 2000 : 1000);
    });
  };
  const restore = (event: PageTransitionEvent) => {
    if (!event.persisted) return;
    leaving = undefined;
    schedule();
  };
  const register = async () => {
    const currentGeneration = generation;
    // A previous page can finish installing while this one is loading.
    // Resolve its registration before queuing another script request.
    const existing = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL).catch(() => undefined);
    if (generation !== currentGeneration) return;
    // A different handler may have cancelled the navigation to protect an edit.
    if (leaving && !leaving.defaultPrevented) return;
    scheme.removeEventListener("change", schedule);
    window.removeEventListener("beforeunload", leave);
    window.removeEventListener("pagehide", hide);
    window.removeEventListener("pageshow", restore);
    if (navigator.serviceWorker.controller || existing?.active) {
      void post(saveData() || !navigator.onLine ? "status" : "warm");
      return;
    }
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).then(() => post(saveData() ? "status" : "warm")).catch(() => emit({ supported: false }));
  };
  // A theme change starts another render. WebKit may still be waiting to
  // deliver beforeunload for a reload requested during that transition.
  scheme.addEventListener("change", schedule);
  window.addEventListener("beforeunload", leave);
  window.addEventListener("pagehide", hide);
  window.addEventListener("pageshow", restore);
  schedule();
}

/** Keeps files that arrived after the first load, which the worker may not have seen, for offline use. */
export function keepForOffline(asset?: string) {
  if (asset) {
    if (pageAssets.has(asset)) return;
    pageAssets.add(asset);
  }
  if (current.supported && !saveData() && navigator.onLine) void post("warm");
}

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
