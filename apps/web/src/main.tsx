import { StrictMode } from "react";
import ReactDOM from "react-dom/client";
import { RouterProvider, createRouter } from "@tanstack/react-router";
import "./index.css";
// Self-hosted Indic fonts. Each face has a unicode-range, so a browser downloads one only when the page shows that script.
import "@fontsource-variable/noto-sans-telugu/wght.css";
import "@fontsource-variable/noto-sans-devanagari/wght.css";
import "@fontsource-variable/noto-sans-arabic/wght.css";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { routeTree } from "./routeTree.gen";
import { initialLocale, LocaleProvider } from "@platform/i18n/react";
import { loadLocale } from "./i18n";
import { initWorkspaceStorage } from "./lib/workspace-storage";
import { registerOffline } from "./lib/offline";
import { AppErrorBoundary, NotFound, RouteError } from "@/components/route-error";

void initWorkspaceStorage();
registerOffline();

const router = createRouter({
  routeTree,
  basepath: import.meta.env.BASE_URL,
  scrollRestoration: true,
  defaultErrorComponent: RouteError,
  defaultNotFoundComponent: NotFound,
});
const queryClient = new QueryClient();

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

const rootElement = document.getElementById("root")!;
// Load the reader's language before the first paint, so it doesn't flash English first.
if (!rootElement.innerHTML) void loadLocale(initialLocale()).finally(() => {
  ReactDOM.createRoot(rootElement).render(
    <StrictMode>
      <AppErrorBoundary>
      <LocaleProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider defaultTheme="light" storageKey="vite-ui-theme">
          <RouterProvider router={router} />
          <Toaster />
        </ThemeProvider>
      </QueryClientProvider>
      </LocaleProvider>
      </AppErrorBoundary>
    </StrictMode>,
  );
});
