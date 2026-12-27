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

function openedAssets() {
  // Preloads can still be in flight or missing from WebKit's timing buffer.
  const links = document.querySelectorAll<HTMLLinkElement>('link[rel="modulepreload"], link[rel="stylesheet"], link[rel="preload"]');
  const paths = [...pageAssets, ...Array.from(links, link => link.href), ...performance.getEntriesByType("resource").map(r => r.name)]
    .map(name => new URL(name, location.href))
    .filter(u => u.origin === location.origin && !u.search && !u.hash && u.pathname.startsWith(import.meta.env.BASE_URL + "assets/"))
    .map(u => u.pathname);
  return [...new Set(paths)];
}

async function post(type: "fill" | "status" | "cancel" | "warm", active?: ServiceWorker) {
  const worker = active ?? navigator.serviceWorker.controller ?? (await navigator.serviceWorker.ready).active;
  const urls = type === "warm" ? openedAssets() : undefined;
  // A tab navigating during activation can miss the worker's initial claim.
  worker?.postMessage({ type, urls, claim: !navigator.serviceWorker.controller });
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
    if (e.data?.type === "opened-assets") {
      e.ports[0]?.postMessage(saveData() || !navigator.onLine ? [] : openedAssets());
    }
    if (e.data?.type === "status") emit({ cached: e.data.cached, total: e.data.total, bytes: e.data.bytes || 0, downloading: !!e.data.downloading });
  });
  // An update can take over even when this document started uncontrolled.
  const refresh = () => void post(saveData() || !navigator.onLine ? "status" : "warm");
  navigator.serviceWorker.addEventListener("controllerchange", refresh);
  // The existing controller already handles navigation and browser-managed
  // updates. Avoid a second registration request on every page.
  if (navigator.serviceWorker.controller) {
    refresh();
    return;
  }
  // Cold visits often pass through several pages in quick succession. Give
  // the first real page a chance to settle before requesting sw.js. WebKit
  // reports a registration interrupted by another navigation as a page error.
  let timer: number | undefined;
  let deadline: number | undefined;
  let frame: number | undefined;
  let generation = 0;
  const scheme = window.matchMedia("(prefers-color-scheme: dark)");
  let appearance = scheme.matches;
  let leaving: BeforeUnloadEvent | undefined;
  const leave = (event: BeforeUnloadEvent) => { leaving = event; };
  const hide = () => {
    generation++;
    window.clearTimeout(timer);
    window.clearTimeout(deadline);
    if (frame !== undefined) window.cancelAnimationFrame(frame);
  };
  const schedule = (changed = false) => {
    hide();
    const token = generation;
    appearance = scheme.matches;
    // On a busy WebKit tab a timer can be delivered before an already queued
    // theme change or pagehide. Yield one task after the paint, then recheck
    // the actual scheme and generation instead of trusting timer order.
    const queue = () => {
      if (token !== generation) return;
      hide();
      const check = generation;
      timer = window.setTimeout(() => {
        if (check !== generation) return;
        if (appearance !== scheme.matches) { schedule(true); return; }
        void register();
      }, 100);
    };
    // Keep a bounded path for tabs where animation frames never arrive.
    // A real appearance change restarts the quiet period only on that page.
    const settle = changed ? 2800 : 1300;
    deadline = window.setTimeout(queue, settle + 450);
    frame = window.requestAnimationFrame(() => {
      timer = window.setTimeout(() => {
        frame = window.requestAnimationFrame(() => { frame = window.requestAnimationFrame(queue); });
      }, settle);
    });
  };
  const appearanceChanged = () => schedule(true);
  const restore = (event: PageTransitionEvent) => {
    if (!event.persisted) return;
    leaving = undefined;
    schedule();
  };
  const register = async () => {
    // Whichever path won cancels the other before the first async lookup.
    hide();
    const currentGeneration = generation;
    // A previous page can finish installing while this one is loading.
    // Resolve its registration before queuing another script request.
    const existing = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL).catch(() => undefined);
    if (generation !== currentGeneration) return;
    if (appearance !== scheme.matches) { schedule(true); return; }
    // A different handler may have cancelled the navigation to protect an edit.
    if (leaving && !leaving.defaultPrevented) return;
    scheme.removeEventListener("change", appearanceChanged);
    window.removeEventListener("beforeunload", leave);
    window.removeEventListener("pagehide", hide);
    window.removeEventListener("pageshow", restore);
    const active = navigator.serviceWorker.controller ?? existing?.active;
    if (active) {
      void post(saveData() || !navigator.onLine ? "status" : "warm", active);
      return;
    }
    try {
      if (!existing?.installing && !existing?.waiting) await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
      // The normal controllerchange listener warms late assets. If the initial
      // claim missed this tab, explicitly ask the active worker to take it.
      const ready = await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller && ready.active) void post("status", ready.active);
    } catch { emit({ supported: false }); }
  };
  // A theme change starts another render. WebKit may still be waiting to
  // deliver beforeunload for a reload requested during that transition.
  scheme.addEventListener("change", appearanceChanged);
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
