import { useContentMessages, useT } from "@/i18n";
import { SourceTextProvider } from "@platform/i18n/react";
import { clearEverything } from "@/lib/site-data";
import { brand } from "@/lib/site";
import { useEffect, useState } from "react";
import { setupHandoff } from "@/lib/handoff";
import { createRootRoute, Link, Outlet, useRouter, useRouterState } from "@tanstack/react-router";
import { UsagePrompt } from "@/components/shell/UsagePrompt";
import { VisitorFooter } from "@/components/shell/VisitorFooter";
import { Sidebar } from "@/components/shell/Sidebar";
import { TopBar } from "@/components/shell/TopBar";
import { PrimaryNavigation } from "@/components/shell/PrimaryNavigation";

/**
 * Plain same-origin links (modules use <a href>, not the router's Link) navigate inside the app
 * instead of reloading the page, so in-memory state such as unsaved learning progress survives.
 */
function useInAppLinks() {
  const router = useRouter();
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || a.target || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || !url.pathname.startsWith(import.meta.env.BASE_URL)) return;
      if (/\.[a-z0-9]+$/i.test(url.pathname)) return; // static files (licences, sandbox page)
      if (url.pathname === window.location.pathname && url.search === window.location.search && url.hash) return; // in-page anchor
      e.preventDefault();
      router.history.push(url.pathname + url.search + url.hash);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [router]);
}

function RootLayout() {
  const t = useT();
  const messages = useContentMessages();
  useInAppLinks();
  const landing = useRouterState({ select: s => s.location.pathname === "/" });
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  // Configured during the first render, so result pages can list targets straight away.
  useState(() => setupHandoff((to) => void router.navigate({ to }), () => router.state.location.pathname));
  return (
    <SourceTextProvider messages={messages}><div className="min-h-screen bg-background text-foreground">
      <a href="#main" className="sr-only focus:not-sr-only focus:block focus:relative focus:z-[60] focus:mx-auto focus:w-fit focus:rounded-md focus:bg-background focus:px-3 focus:py-3 focus:outline-primary">{t("nav.skip")}</a>
      {!landing && <aside id="desktop-sidebar" className={`no-print fixed inset-y-0 start-0 z-40 hidden w-64 border-e bg-sidebar px-3 py-4 ${collapsed ? "" : "lg:block"}`}>
        <Sidebar />
      </aside>}
      <div className={`pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-0 ${landing || collapsed ? "" : "lg:ps-64"}`}>
        <div className="no-print"><TopBar collapsed={landing || collapsed} onToggleSidebar={landing ? undefined : () => setCollapsed(!collapsed)} /></div>
        {import.meta.env.PROD && import.meta.env.VITE_TOOL_USAGE === "1" && <UsagePrompt />}
        <main id="main" tabIndex={-1} className="outline-none">
          <Outlet />
        </main>
        <footer className="no-print border-t">
          <div className="mx-auto flex max-w-7xl flex-col flex-wrap gap-3 px-6 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <span>
              <span className="font-display font-semibold text-foreground">{brand.name}</span>
            </span>
            <span>{t("footer.promise")}</span>
            <span className="flex flex-wrap items-center gap-2">
              <Link to="/privacy" className="rounded px-2 py-1 font-medium text-foreground underline-offset-2 hover:underline">{t("footer.trust")}</Link>
              <Link to="/contact" hrefLang="en" className="rounded px-2 py-1 font-medium text-foreground underline-offset-2 hover:underline">{t("footer.reportAbuse")}</Link>
              <Link to="/my-data" className="rounded px-2 py-1 font-medium text-foreground underline-offset-2 hover:underline">{t("footer.myData")}</Link>
              <Link to="/settings" className="rounded px-2 py-1 font-medium text-foreground underline-offset-2 hover:underline">{t("footer.settings")}</Link>
              <a href="/licenses/THIRD_PARTY_NOTICES.txt" className="rounded px-2 py-1 font-medium text-foreground underline-offset-2 hover:underline">{t("footer.licences")}</a>
              <Link to="/sponsors" className="rounded px-2 py-1 font-medium text-foreground underline-offset-2 hover:underline">{t("footer.sponsors")}</Link>
              {brand.feedbackUrl && <a href={brand.feedbackUrl} target="_blank" rel="noopener noreferrer" className="rounded px-2 py-1 font-medium text-foreground underline-offset-2 hover:underline">{t("footer.feedback")}</a>}
              <button type="button" className="rounded border px-2 py-1 font-medium hover:bg-muted" onClick={() => void clearEverything()}>{t("footer.clear")}</button>
            </span>
          </div>
          {import.meta.env.VITE_VISITORS === "1" && <VisitorFooter />}
        </footer>
      </div>
      <PrimaryNavigation mobile />
    </div></SourceTextProvider>
  );
}

export const Route = createRootRoute({
  component: RootLayout,
});
