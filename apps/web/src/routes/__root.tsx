import { LOCALES, type Locale } from "@platform/i18n";
import { useLocale, useT } from "@/i18n";
import { clearEverything } from "@/lib/site-data";
import { brand } from "@/lib/site";
import { useEffect } from "react";
import { createRootRoute, Link, Outlet, useRouter } from "@tanstack/react-router";
import { useTheme } from "@/components/theme-provider";

function Logo() {
  return (
    <div className="flex items-center gap-2">
      <svg width="26" height="26" viewBox="0 0 26 26" fill="none" className="text-lime-300" aria-hidden>
        <path d="M4 18a9 9 0 0 1 9-14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M8 18a5 5 0 0 1 5-10" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" opacity="0.6" />
        <path d="M13 13l9 9" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="13" cy="13" r="2" fill="currentColor" />
      </svg>
      <span className="font-display text-lg font-bold tracking-tight text-white">{brand.name}</span>
    </div>
  );
}

function ThemeToggle() {
  const t = useT();
  const { theme, setTheme } = useTheme();
  const dark = theme === "dark" || (theme === "system" && typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  return (
    <button
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label={t("nav.toggleTheme")}
      className="grid size-9 place-items-center rounded-full border border-white/15 text-white/90 transition-all duration-300 hover:scale-105 hover:bg-white/10"
    >
      {dark ? (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" strokeLinecap="round" /></svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" strokeLinejoin="round" /></svg>
      )}
    </button>
  );
}

function LanguagePicker() {
  const t = useT();
  const { locale, setLocale } = useLocale();
  return (
    <select
      aria-label={t("nav.language")}
      value={locale}
      onChange={(e) => setLocale(e.target.value as Locale)}
      className="h-9 rounded-full border border-white/15 bg-[#101525] px-2 font-system text-sm text-white/90 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-lime-300"
    >
      {LOCALES.map((l) => <option key={l.code} value={l.code} lang={l.code}>{l.code === "en" ? l.nativeName : `${l.nativeName} (${l.englishName})`}</option>)}
    </select>
  );
}

function Nav() {
  const t = useT();
  const link = "rounded-full px-3 py-1.5 text-white/85 hover:bg-white/10 [&.active]:bg-white/15 [&.active]:text-white";
  return (
    <header className="sticky top-0 z-50 bg-[#101525] px-3 py-2 sm:px-4">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 sm:px-2">
        <Link to="/" aria-label={t("nav.home", { name: brand.name })}><Logo /></Link>
        <nav aria-label={t("nav.main")} className="flex flex-wrap items-center gap-1 text-sm">
          <Link to="/" activeOptions={{ exact: true }} className={link}>{t("nav.allTools")}</Link>
          <Link to="/careers" search={{ view: "find" }} className={link}>{t("nav.careers")}</Link>
          <LanguagePicker />
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}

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
  useInAppLinks();
  return (
    <div className="min-h-screen bg-background text-foreground">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-md focus:bg-background focus:px-3 focus:py-2">{t("nav.skip")}</a>
      <div className="no-print"><Nav /></div>
      <main id="main" tabIndex={-1} className="outline-none">
        <Outlet />
      </main>
      <footer className="no-print border-t">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-6 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span>
            <span className="font-display font-semibold text-foreground">{brand.name}</span>
            {brand.temporaryName && <span className="ml-1 text-xs">{t("brand.workingName")}</span>}
          </span>
          <span>{t("footer.promise")}</span>
          <span className="flex flex-wrap items-center gap-2">
            <Link to="/settings" className="rounded px-2 py-1 font-medium text-foreground underline-offset-2 hover:underline">{t("footer.settings")}</Link>
            <button className="rounded border px-2 py-1 font-medium hover:bg-muted" onClick={() => void clearEverything()}>{t("footer.clear")}</button>
          </span>
        </div>
      </footer>
    </div>
  );
}

export const Route = createRootRoute({
  component: RootLayout,
});
