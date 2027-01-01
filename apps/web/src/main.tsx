import { StrictMode } from "react";
import ReactDOM from "react-dom/client";
import { flushSync } from "react-dom";
import { RouterProvider, createRouter } from "@tanstack/react-router";
import "./index.css";
// Self-hosted Indic fonts. Each face has a unicode-range, so a browser downloads one only when the page shows that script.
import "@fontsource-variable/noto-sans-telugu/wght.css";
import "@fontsource-variable/noto-sans-devanagari/wght.css";
import "@fontsource-variable/noto-sans-arabic/wght.css";
import { ThemeProvider } from "@/components/theme-provider";
import { routeTree } from "./routeTree.gen";
import { initialLocale, LocaleProvider } from "@platform/i18n/react";
import { loadLocale, tNow } from "./i18n";
import { initWorkspaceStorage } from "./lib/workspace-storage";
import { observeResolvedPages } from "./lib/analytics";
import { listenForInstall } from "./lib/install";
import { registerOffline } from "./lib/offline";
import { AppErrorBoundary, NotFound, RouteError, RoutePending } from "@/components/route-error";

// Finish interrupted-restore recovery before language/theme/preferences first render.
let storageIssue = false;
const storageReady = initWorkspaceStorage().catch(() => { storageIssue = true; });
listenForInstall();
// Offline, explain why a tool is missing. Genuine online failures still
// get the router's one-time reload to recover from an outdated deployment.
window.addEventListener("vite:preloadError", e => { if (!navigator.onLine && e.payload instanceof Error) e.payload.message = tNow("error.notSaved"); });

const router = createRouter({
  routeTree,
  basepath: import.meta.env.BASE_URL,
  scrollRestoration: true,
  defaultErrorComponent: RouteError,
  defaultNotFoundComponent: NotFound,
  defaultPendingComponent: RoutePending,
  defaultPendingMs: 150,
  // Keep feedback for a stalled route, but never hold back a ready page.
  defaultPendingMinMs: 0,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

const rootElement = document.getElementById("root")!;
// A page built for one tool (build/pages.ts) has a plain summary in #root, which the app replaces.
// Any other content means the app is already mounted (a repeated module run in development).
const mountable = !rootElement.firstElementChild || rootElement.firstElementChild.matches("main.prerender");
if (mountable) {
  const root = ReactDOM.createRoot(rootElement);
  const render = () => root.render(
    <StrictMode>
      <AppErrorBoundary>
      {storageIssue && <p role="alert" className="m-4 rounded-xl border border-destructive p-4 text-destructive">{tNow("restore.recoveryBlocked")}</p>}
      <LocaleProvider>
        <ThemeProvider defaultTheme="system" storageKey="vite-ui-theme">
          <RouterProvider router={router} />
        </ThemeProvider>
      </LocaleProvider>
      </AppErrorBoundary>
    </StrictMode>,
  );

  // During startup WebKit can finish storage recovery *after* a reload has begun.
  // Do not mount the outgoing page or let its cancelled imports trigger the router's
  // stale-release reload. Detach as soon as the first route is ready, before editing.
  let leaving = false;
  const leave = (event: BeforeUnloadEvent) => {
    if (event.defaultPrevented) return;
    leaving = true;
    flushSync(() => root.render(null));
    window.addEventListener("pageshow", () => {
      leaving = false;
      render();
    }, { once: true });
  };
  window.addEventListener("beforeunload", leave);
  // On later transitions, WebKit can cancel the pending lazy route as
  // another document starts loading. Rendering that cancelled import would
  // trigger a stale-release reload and cancel the new destination. Only
  // detach if an import actually failed during an uncancelled departure.
  let departure: BeforeUnloadEvent | undefined;
  const noteDeparture = (event: BeforeUnloadEvent) => { departure = event; };
  window.addEventListener("pageshow", () => { departure = undefined; });
  window.addEventListener("vite:preloadError", () => {
    if (departure && !leaving) leave(departure);
  });
  router.subscribe("onBeforeLoad", () => {
    departure = undefined;
    window.addEventListener("beforeunload", noteDeparture);
  });
  const measure = observeResolvedPages();
  router.subscribe("onResolved", () => {
    // An unmatched route, loading state or error boundary is not a tool open.
    measure?.(router.state.matches.every(m => !m._notFound && m.status === "success") ? router.state.location.pathname : "");
    window.removeEventListener("beforeunload", noteDeparture);
    departure = undefined;
  });
  // A tool can mount before onResolved installs the worker listeners.
  // Remember only the startup request until the first successful route.
  let offlineRequested = false;
  const requestOffline = () => { offlineRequested = true; };
  window.addEventListener("toolkit:offline-use", requestOffline, { once: true });
  const missingSummary = document.querySelector("body > main.prerender");
  // React can first commit an empty shell while the lazy route is arriving.
  // Keep the static heading and links until either the page or its accessible
  // loading/error state is actually in the DOM, then remove them before paint.
  const summary = rootElement.querySelector(":scope > main.prerender");
  if (summary) {
    rootElement.after(summary);
    const firstContent = new MutationObserver(() => {
      if (!rootElement.firstElementChild) return;
      summary.remove();
      firstContent.disconnect();
    });
    firstContent.observe(rootElement, { childList: true });
  }
  const finish = router.subscribe("onResolved", () => {
    if (leaving) return;
    missingSummary?.remove();
    window.removeEventListener("beforeunload", leave);
    // A missing page can be left as soon as its static heading appears. WebKit
    // cancels an in-flight sw.js registration on that navigation. Stay subscribed
    // for the first real page, including an in-app link from the 404 to /tools.
    // TanStack marks unmatched paths on the parent and thrown notFound() in status.
    if (router.state.matches.some(match => match._notFound || match.status !== "success")) return;
    finish();
    window.removeEventListener("toolkit:offline-use", requestOffline);
    registerOffline(offlineRequested);
  });

  // Load the reader's language before the first paint, so it doesn't flash English first.
  void storageReady.then(() => loadLocale(initialLocale())).finally(() => {
    if (!leaving) render();
  });
}
