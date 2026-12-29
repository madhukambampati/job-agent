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
export function registerOffline(startRequested = false) {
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
  if (navigator.serviceWorker.controller?.state === "activated") {
    refresh();
    return;
  }
  // Cold visits often pass through several pages in quick succession. Give
  // the first real page a chance to settle before requesting sw.js. WebKit
  // reports a registration interrupted by another navigation as a page error.
  // A same-origin document was replaced before any worker took control.
  // Give a sequence of hard navigations time to settle, without storing any
  // history. Keep the first visit, reload, explicit actions and upper bound.
  const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  const stableMs = navigation?.type === "navigate" && navigation.unloadEventEnd > 0 ? 1800 : 800;
  let timer: number | undefined;
  let deadline: number | undefined;
  let frame: number | undefined;
  let generation = 0;
  const scheme = window.matchMedia("(prefers-color-scheme: dark)");
  let appearance = scheme.matches;
  let leaving: BeforeUnloadEvent | undefined;
  const leave = (event: BeforeUnloadEvent) => { leaving = event; };
  const startup = new AbortController();
  const { signal } = startup;
  let retried = false;
  let registering = false;
  let watched: ServiceWorker | undefined;
  const canStart = () => !signal.aborted && !document.hidden && navigator.onLine &&
    (!leaving || leaving.defaultPrevented);
  const hide = () => {
    generation++;
    window.clearTimeout(timer);
    window.clearTimeout(deadline);
    if (frame !== undefined) window.cancelAnimationFrame(frame);
  };
  const schedule = (changed = false) => {
    hide();
    if (!canStart()) return;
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
    // Don't count time blocked on a font or a long layout as time spent
    // reading this page. Two quick frames immediately after a stall used to
    // start a fetch even while WebKit was processing the next navigation.
    const delay = changed ? 2800 : retried ? 350 : 0;
    deadline = window.setTimeout(queue, (delay || 2200) + 450);
    const settleAfterLoad = () => {
      if (token !== generation) return;
      let since = 0, previous = 0;
      const paint = (now: number) => {
        if (token !== generation) return;
        if (!previous || now - previous > 64) since = now;
        else if (delay || now - since >= stableMs) { queue(); return; }
        previous = now;
        frame = window.requestAnimationFrame(paint);
      };
      void document.fonts.ready.then(() => {
        if (token === generation) frame = window.requestAnimationFrame(paint);
      });
    };
    if (delay) timer = window.setTimeout(settleAfterLoad, delay);
    else if (document.readyState === "complete") settleAfterLoad();
    else window.addEventListener("load", settleAfterLoad, { once: true, signal });
  };
  const restore = (event: PageTransitionEvent) => {
    if (!event.persisted) return;
    leaving = undefined;
    schedule();
  };
  let handover: number | undefined;
  let claims = 0;
  const finish = () => {
    hide();
    window.clearTimeout(handover);
    startup.abort();
  };
  const adopt = (worker: ServiceWorker) => {
    if (signal.aborted) return;
    if (navigator.serviceWorker.controller?.state === "activated") {
      finish();
      return;
    }
    // The previous tab can finish activation while this document is loading.
    // An active registration alone does not mean it controls this page.
    if (!canStart() || handover !== undefined || claims >= 3 || worker.state !== "activated") return;
    claims++;
    void post(saveData() ? "status" : "warm", worker);
    handover = window.setTimeout(() => {
      handover = undefined;
      adopt(navigator.serviceWorker.controller ?? worker);
    }, 400 * claims);
  };
  const interrupted = (error?: unknown) => {
    if (!canStart()) return; // Visibility, restoration or reconnect will reschedule.
    if (!retried && !(error instanceof DOMException && error.name === "SecurityError")) {
      retried = true;
      schedule();
      return;
    }
    finish();
    emit({ supported: false, downloading: false });
  };
  const watch = (registration: ServiceWorkerRegistration) => {
    const worker = registration.active ?? registration.waiting ?? registration.installing;
    if (!worker) { interrupted(); return; }
    if (worker === watched) { adopt(worker); return; }
    watched = worker;
    // A failed install never resolves serviceWorker.ready. Detect the discarded
    // worker so a connection lost during the shell download can recover too.
    const changed = () => {
      if (worker !== watched || signal.aborted) return;
      if (worker.state === "redundant") {
        worker.removeEventListener("statechange", changed);
        interrupted();
      } else if (worker.state === "activated") adopt(worker);
    };
    worker.addEventListener("statechange", changed, { signal });
    changed();
  };
  const register = async () => {
    if (!canStart() || registering) return;
    // Whichever path won cancels the other before the first async lookup.
    hide();
    const currentGeneration = generation;
    // An interrupted lookup does not prove there is no registration.
    let existing: ServiceWorkerRegistration | undefined;
    try {
      existing = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL);
    } catch (error) {
      if (generation === currentGeneration) interrupted(error);
      return;
    }
    if (generation !== currentGeneration || !canStart()) return;
    if (appearance !== scheme.matches) { schedule(true); return; }
    if (existing?.active || existing?.installing || existing?.waiting) {
      watch(existing);
      // The outgoing page might have started installation but left before
      // sending this route's assets. Hand them over to the same worker.
      if (existing.installing && !existing.active && !saveData()) void post("warm", existing.installing);
      return;
    }
    if (navigator.serviceWorker.controller) { adopt(navigator.serviceWorker.controller); return; }
    registering = true;
    try {
      watch(await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`));
    } catch (error) {
      interrupted(error);
    } finally {
      registering = false;
    }
  };
  // A theme change starts another render. WebKit may still be waiting to
  // deliver beforeunload for a reload requested during that transition.
  scheme.addEventListener("change", () => schedule(true), { signal });
  window.addEventListener("beforeunload", leave, { signal });
  window.addEventListener("pagehide", hide, { signal });
  window.addEventListener("pageshow", restore, { signal });
  window.addEventListener("offline", hide, { signal });
  window.addEventListener("online", () => { retried = false; schedule(); }, { signal });
  document.addEventListener("visibilitychange", () => schedule(), { signal });
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (navigator.serviceWorker.controller) adopt(navigator.serviceWorker.controller);
  }, { signal });
  // A second document can see ready before our cold-start lookup runs.
  // Observe that registration directly without issuing another script request.
  void navigator.serviceWorker.ready.then(registration => {
    if (!signal.aborted) watch(registration);
  });
  // A keyboard user can traverse a menu and leave the page before the
  // passive timer fires. Start once at the first real focus traversal,
  // while still on this document. Option+Tab reaches links on macOS.
  const traverse = (event: KeyboardEvent) => {
    if (!event.isTrusted || event.key !== "Tab" || event.repeat || event.ctrlKey || event.metaKey || event.isComposing) return;
    document.removeEventListener("keydown", traverse, true);
    if (!watched && !retried) void register();
  };
  document.addEventListener("keydown", traverse, { capture: true, signal });
  // Selecting a file, editing a value or pressing a link can start work on
  // another document. Invalidate a cold lookup that was still pending when
  // the interaction began. An in-flight registration must finish on its own.
  // Bound the quiet period so a user who keeps typing still gets offline use.
  let settleUntil: number | undefined;
  // Overlap startup with a local edit, a confirmed save or an approved model download.
  // Otherwise the passive timer can fire as the user leaves the editor.
  // WebKit may also lose cached models if the first document leaves early.
  const startNow = () => {
    settleUntil = 0;
    if (!watched && !retried) void register();
  };
  window.addEventListener("toolkit:offline-use", startNow, { signal });
  const defer = () => {
    if (registering || watched || retried || !canStart()) return;
    const now = performance.now();
    settleUntil ??= now + 2200;
    if (now < settleUntil) schedule();
  };
  // Rotation and viewport changes can invalidate a pending cold lookup
  // just like input. The same bound lets a continuously resized tab start.
  window.addEventListener("resize", defer, { signal });
  document.addEventListener("pointerdown", defer, { capture: true, signal });
  document.addEventListener("input", defer, { capture: true, signal });
  document.addEventListener("change", event => {
    if (event.target instanceof HTMLInputElement && event.target.type === "file") defer();
  }, { capture: true, signal });
  if (startRequested) startNow();
  else schedule();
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
