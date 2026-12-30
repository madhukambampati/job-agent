import { useLayoutEffect, useRef, useState } from "react";
import { VisitorCount, type Counts } from "./VisitorCount";

export function VisitorFooter() {
  const [counts, setCounts] = useState<Counts | null>(null);
  const anchor = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (location.origin !== "https://toolkit-ondevice.pages.dev") return;
    const mountedAt = performance.now();
    let stopped = false, near = false, lastVisit = -Infinity, lastFetch = -Infinity;
    let timer: number | undefined, request: AbortController | undefined;
    // WebKit may run queued callbacks between beforeunload and pagehide. Check
    // the final event state when the callback runs, since another listener can
    // still cancel navigation to protect an unsaved document.
    let leaving: BeforeUnloadEvent | undefined;
    const leave = (event: BeforeUnloadEvent) => { leaving = event; };
    const pause = () => {
      clearTimeout(timer);
      request?.abort();
      request = undefined;
      lastFetch = -Infinity;
      setCounts(null);
    };
    const update = async () => {
      clearTimeout(timer);
      if (stopped || document.hidden || !navigator.onLine) return pause();
      if (request || (leaving && !leaving.defaultPrevented)) return;
      const now = performance.now();
      const readOnly = navigator.webdriver || navigator.doNotTrack === "1" ||
        (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl ||
        now - lastVisit < 120_000;
      // A totals-only read can wait through a short pass-through visit. Give
      // the initial layout time to settle even if the footer briefly appears
      // before the tool. Countable visits and normal refreshes keep their timing.
      const firstRead = readOnly && observer ? mountedAt + (near ? 350 : 2_000) : 0;
      const nextRefresh = lastFetch + (near ? 30_000 : 120_000);
      const delay = Math.max(firstRead, nextRefresh) - now;
      if (delay > 0) {
        timer = window.setTimeout(update, Math.ceil(delay));
        return;
      }
      const active = new AbortController();
      request = active;
      const timeout = window.setTimeout(() => active.abort(), 8_000);
      lastFetch = now;
      try {
        const res = await fetch("/api/visitors", {
          method: "POST", headers: { "X-Toolkit-Visitors": readOnly ? "read" : "visit" },
          credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer",
          redirect: "error", signal: active.signal,
        });
        const data = res.status === 200 && res.headers.get("content-type")?.includes("application/json")
          ? await res.json() : null;
        if (request !== active) return;
        if (Number.isSafeInteger(data?.monthly) && Number.isSafeInteger(data?.live) &&
            data.live >= 0 && data.monthly >= data.live) {
          if (!readOnly) lastVisit = lastFetch;
          setCounts({ monthly: data.monthly, live: data.live });
        } else setCounts(null);
      } catch {
        if (request === active) setCounts(null);
      } finally {
        clearTimeout(timeout);
        if (request === active) {
          request = undefined;
          if (!stopped) timer = window.setTimeout(update, near ? 30_000 : 120_000);
        }
      }
    };
    const resume = () => {
      leaving = undefined;
      void update();
    };
    const observer = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(([item]) => {
      if (!stopped && item && item.isIntersecting !== near) {
        near = item.isIntersecting;
        void update();
      }
    }, { rootMargin: "120px" }) : null;
    if (anchor.current) observer?.observe(anchor.current);
    timer = window.setTimeout(update, 0);
    document.addEventListener("visibilitychange", update);
    window.addEventListener("offline", pause);
    window.addEventListener("online", update);
    window.addEventListener("pagehide", pause);
    window.addEventListener("beforeunload", leave);
    window.addEventListener("pageshow", resume);
    return () => {
      stopped = true;
      observer?.disconnect();
      clearTimeout(timer);
      request?.abort();
      request = undefined;
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("offline", pause);
      window.removeEventListener("online", update);
      window.removeEventListener("pagehide", pause);
      window.removeEventListener("beforeunload", leave);
      window.removeEventListener("pageshow", resume);
    };
  }, []);

  return <div ref={anchor} className="mx-auto max-w-7xl px-6">
    {counts && <div className="pb-6"><VisitorCount {...counts} /></div>}
  </div>;
}
