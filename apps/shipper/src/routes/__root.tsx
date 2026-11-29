import { clearGuestData, useSaveStatus } from "@/lib/store";
import { createRootRoute, Link, Outlet } from "@tanstack/react-router";
import { useState } from "react";
import { useTheme } from "@/components/theme-provider";
import { CloudSync } from "@/components/cloud-sync";
import { signOutUser, useSession } from "@/lib/auth-client";

function Account() {
  const { data: session, isPending } = useSession();
  const [open, setOpen] = useState(false);
  if (isPending) return <span className="hidden h-9 w-20 animate-pulse rounded-full bg-white/10 sm:block" />;
  if (!session) {
    return (
      <Link to="/signin" className="rounded-full border border-white/20 px-4 py-2 text-sm font-medium text-white transition-all duration-300 hover:bg-white/10">
        Sign in
      </Link>
    );
  }
  const name = session.user.name || session.user.email;
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className="flex items-center gap-2 rounded-full border border-white/20 px-3 py-1.5 text-sm font-medium text-white hover:bg-white/10">
        <span className="grid size-6 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{name.slice(0, 1).toUpperCase()}</span>
        <span className="hidden max-w-[110px] truncate lg:inline">{name}</span>
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-60 rounded-xl border bg-background p-2 text-foreground shadow-xl">
          <p className="truncate px-3 py-2 text-xs text-muted-foreground">{session.user.email}</p>
          <p className="px-3 pb-2 text-xs text-muted-foreground">Your workspace syncs to Shipper Cloud.</p>
          <button onClick={() => { setOpen(false); void signOutUser(); }} className="w-full rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-muted">Sign out</button>
        </div>
      )}
    </div>
  );
}

const navItems = [
  { view: "find", label: "Find Jobs" },
  { view: "review", label: "Review Application" },
  { view: "tracker", label: "Tracker" },
] as const;

function Logo() {
  return (
    <div className="flex items-center gap-2">
      <svg width="26" height="26" viewBox="0 0 26 26" fill="none" className="text-lime-300" aria-hidden>
        <path d="M4 18a9 9 0 0 1 9-14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M8 18a5 5 0 0 1 5-10" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" opacity="0.6" />
        <path d="M13 13l9 9" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="13" cy="13" r="2" fill="currentColor" />
      </svg>
      <span className="flex items-baseline gap-1 font-display">
        <span className="text-lg font-bold tracking-tight text-white">Job</span>
        <span className="text-xs font-medium uppercase tracking-[0.3em] text-white/85">Agent</span>
      </span>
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
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky inset-x-0 top-0 z-50 bg-[#101525] px-3 py-2 sm:px-4">
      <nav className="glass-nav mx-auto flex max-w-5xl items-center justify-between gap-2 py-2 pl-3 pr-2 sm:gap-4 sm:pl-5">
        <Link to="/" search={{ view: "find" }} aria-label="Job Agent home"><Logo /></Link>
        <div className="hidden items-center gap-1 md:flex">
          {navItems.map((n) => (
            <Link
              key={n.view}
              to="/"
              search={{ view: n.view }}
              hash="workspace"
              className="rounded-full px-4 py-2 text-sm font-medium text-white/90 transition-all duration-300 hover:bg-white/10 hover:text-white"
              activeOptions={{ includeSearch: true, includeHash: false }}
              activeProps={{ className: "bg-white/10 !text-white" }}
            >
              {n.label}
            </Link>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          {import.meta.env.VITE_CONVEX_URL && <Account />}
          <Link
            to="/"
            search={{ view: "find" }}
            hash="workspace"
            className="hidden rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground transition-all duration-300 hover:scale-105 hover:bg-primary/90 sm:inline-flex"
          >
            Start search
          </Link>
          <button onClick={() => setOpen(!open)} aria-label="Menu" className="grid size-9 place-items-center rounded-full text-white md:hidden">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d={open ? "M6 6l12 12M18 6L6 18" : "M4 7h16M4 12h16M4 17h16"} /></svg>
          </button>
        </div>
      </nav>
      {open && (
        <div className="mx-auto mt-2 max-w-5xl rounded-2xl border bg-background p-2 shadow-xl md:hidden">
          {navItems.map((n) => (
            <Link key={n.view} to="/" search={{ view: n.view }} hash="workspace" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 text-sm font-medium text-foreground hover:bg-muted">
              {n.label}
            </Link>
          ))}
        </div>
      )}
    </header>
  );
}

function GuestStorageStatus() {
  const status = useSaveStatus();
  return status.kind === "error"
    ? <p role="alert" className="sticky top-16 z-40 border-b bg-background px-4 py-2 text-center text-sm font-medium text-destructive">{status.message}</p>
    : null;
}

export const Route = createRootRoute({
  component: () => (
    <div className="min-h-screen bg-background text-foreground">
      {import.meta.env.VITE_CONVEX_URL && <CloudSync />}
      <a href="#workspace" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-md focus:bg-background focus:px-3 focus:py-2">Skip to workspace</a>
      <Nav />
      {!import.meta.env.VITE_CONVEX_URL && <GuestStorageStatus />}
      <Outlet />
      <footer className="border-t">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-6 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span className="font-display font-semibold text-foreground">Job Agent</span>
          <span>Nothing is submitted without your approval.</span>
          {!import.meta.env.VITE_CONVEX_URL && <div className="flex flex-wrap items-center gap-2">
            <span>Résumé and tracker data stay in this browser.</span>
            <button className="rounded border px-2 py-1 font-medium hover:bg-muted" onClick={() => {
              if (window.confirm("Clear your résumé, drafts, preferences, and tracker on this device?")) clearGuestData();
            }}>Clear browser data</button>
          </div>}
        </div>
      </footer>
    </div>
  ),
});
