import { StrictMode } from "react";
import ReactDOM from "react-dom/client";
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
import { listenForInstall } from "./lib/install";
import { registerOffline } from "./lib/offline";
import { AppErrorBoundary, NotFound, RouteError, RoutePending } from "@/components/route-error";

// Finish interrupted-restore recovery before language/theme/preferences first render.
let storageIssue = false;
const storageReady = initWorkspaceStorage().catch(() => { storageIssue = true; });
listenForInstall();
// A part of the site that was never opened can't load offline. Say so instead of showing the browser's own message.
// Online the message stays as it is: the router recognises it and reloads once, which picks up a new release.
window.addEventListener("vite:preloadError", e => { if (!navigator.onLine && e.payload instanceof Error) e.payload.message = tNow("error.notSaved"); });
registerOffline();

const router = createRouter({
  routeTree,
  basepath: import.meta.env.BASE_URL,
  scrollRestoration: true,
  defaultErrorComponent: RouteError,
  defaultNotFoundComponent: NotFound,
  defaultPendingComponent: RoutePending,
  defaultPendingMs: 150,
  defaultPendingMinMs: 200,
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
// Load the reader's language before the first paint, so it doesn't flash English first.
if (mountable) void storageReady.then(() => loadLocale(initialLocale())).finally(() => {
  ReactDOM.createRoot(rootElement).render(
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
});
