import { clearGuestData, useSaveStatus } from "@/lib/store";
import { brand } from "@/lib/site";
import { createRootRoute, Link, Outlet } from "@tanstack/react-router";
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
  const { theme, setTheme } = useTheme();
  const dark = theme === "dark" || (theme === "system" && typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  return (
    <button
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label="Toggle theme"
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

function Nav() {
  return (
    <header className="sticky top-0 z-50 bg-[#101525] px-3 py-2 sm:px-4">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 sm:px-2">
        <Link to="/" aria-label={`${brand.name} home`}><Logo /></Link>
        <nav aria-label="Main" className="flex items-center gap-1 text-sm">
          <Link to="/" activeOptions={{ exact: true }} className="rounded-full px-3 py-1.5 text-white/85 hover:bg-white/10 [&.active]:bg-white/15 [&.active]:text-white">All tools</Link>
          <Link to="/careers" search={{ view: "find" }} className="rounded-full px-3 py-1.5 text-white/85 hover:bg-white/10 [&.active]:bg-white/15 [&.active]:text-white">Careers</Link>
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}

function GuestStorageStatus() {
  const status = useSaveStatus();
  return status.kind === "error"
    ? <p role="alert" className="sticky top-16 z-40 border-b bg-background px-4 py-2 text-center text-sm font-medium text-destructive">{status.message}</p>
    : null;
}

function clearAllSiteData() {
  if (!window.confirm("Delete everything this site has stored in this browser? This includes your résumé, job tracker, remembered business details, Markdown draft and preferences.")) return;
  clearGuestData();
  try {
    window.localStorage.clear();
    window.sessionStorage.clear();
  } catch {
    /* storage unavailable */
  }
  window.location.reload();
}

export const Route = createRootRoute({
  component: () => (
    <div className="min-h-screen bg-background text-foreground">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-md focus:bg-background focus:px-3 focus:py-2">Skip to content</a>
      <div className="no-print"><Nav /></div>
      <GuestStorageStatus />
      <main id="main" tabIndex={-1} className="outline-none">
        <Outlet />
      </main>
      <footer className="no-print border-t">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-6 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span>
            <span className="font-display font-semibold text-foreground">{brand.name}</span>
            {brand.temporaryName && <span className="ml-1 text-xs">(working name)</span>}
          </span>
          <span>Free. No account. Tools run in your browser and nothing you enter is uploaded.</span>
          <button className="rounded border px-2 py-1 font-medium hover:bg-muted" onClick={clearAllSiteData}>Clear all site data</button>
        </div>
      </footer>
    </div>
  ),
});
