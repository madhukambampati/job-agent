import { useEffect, useState } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import * as Dialog from "@radix-ui/react-dialog";
import { Ban, ChevronDown, Droplets, Gift, HandHeart, HardDrive, Languages, Lock, Menu, Moon, Search, Sun, X } from "lucide-react";
import { LOCALES, type Locale } from "@platform/i18n";
import { useLocale, useT } from "@/i18n";
import { useTheme } from "@/components/theme-provider";
import { Logo, Sidebar } from "./Sidebar";
import { PrimaryNavigation } from "./PrimaryNavigation";
import { useToolSearch } from "@/lib/tool-search";
import { brand } from "@/lib/site";

function ThemeToggle() {
  const t = useT();
  const { theme, setTheme } = useTheme();
  const dark = theme === "dark" || (theme === "system" && typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  return (
    <button type="button" onClick={() => setTheme(dark ? "light" : "dark")} aria-label={t("nav.toggleTheme")}
      className="grid size-11 shrink-0 place-items-center rounded-full border bg-card text-foreground/80 hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary">
      {dark ? <Sun aria-hidden className="size-4" /> : <Moon aria-hidden className="size-4" />}
    </button>
  );
}

function LanguagePicker() {
  const t = useT();
  const { locale, setLocale } = useLocale();
  return (
    <span className="relative inline-flex h-11 w-[5.5rem] shrink-0 items-center justify-center gap-1.5 rounded-full border border-transparent bg-muted/60 font-semibold hover:border-primary/30 focus-within:outline-2 focus-within:outline-primary">
      <Languages aria-hidden className="size-4" />
      <span aria-hidden lang="en" dir="ltr">{locale.toUpperCase()}</span>
      <ChevronDown aria-hidden className="size-3.5" />
      <select aria-label={t("nav.language")} value={locale} onChange={(e) => setLocale(e.target.value as Locale)}
        className="absolute inset-0 h-full w-full cursor-pointer rounded-full opacity-0">
        {LOCALES.map((l) => <option key={l.code} value={l.code} lang={l.code}>{l.nativeName}</option>)}
      </select>
    </span>
  );
}

/** Site-wide tool search: Ctrl+K or / focuses it; submitting opens All Tools filtered by the words. */
export function GlobalSearch({ big = false, id = "global-search" }: { big?: boolean; id?: string }) {
  const t = useT();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  return (
    <form role="search" className="relative w-full" onSubmit={(e) => { e.preventDefault(); void navigate({ to: "/tools", search: q.trim() ? { q: q.trim() } : {} }); }}>
      <label htmlFor={id} className="sr-only">{t("home.searchLabel")}</label>
      <Search aria-hidden className={`pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground ${big ? "size-5" : "size-4"}`} />
      <input id={id} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("home.searchPlaceholder")}
        aria-describedby={big ? undefined : `${id}-hint`}
        className={`w-full rounded-xl border bg-card ps-10 pe-16 text-foreground shadow-sm placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-primary ${big ? "h-12 text-base" : "h-10 text-sm"}`} />
      {!big && <span id={`${id}-hint`} className="sr-only">{t("nav.searchShortcut")}</span>}
      <kbd aria-hidden className="pointer-events-none absolute end-3 top-1/2 hidden -translate-y-1/2 rounded border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground sm:block">Ctrl K</kbd>
    </form>
  );
}

const BADGES = [
  { icon: Ban, key: "badge.noSignup" },
  { icon: Droplets, key: "badge.noWatermark" },
  { icon: HardDrive, key: "badge.local" },
  { icon: Lock, key: "badge.noUpload" },
  { icon: Gift, key: "badge.free" },
] as const;

export function TrustBadges({ className = "" }: { className?: string }) {
  const t = useT();
  return (
    <ul className={`flex flex-wrap gap-2 ${className}`}>
      {BADGES.map(({ icon: Icon, key }) => (
        <li key={key} className="inline-flex items-center gap-1.5 rounded-lg border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground/80">
          <Icon aria-hidden className="size-3.5 text-primary" />{t(key)}
        </li>
      ))}
    </ul>
  );
}

function MobileMenu() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const path = useRouterState({ select: (s) => s.location.href });
  useEffect(() => setOpen(false), [path]);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button type="button" aria-label={t("nav.menu")} className="grid size-11 shrink-0 place-items-center rounded-xl border bg-card lg:hidden focus-visible:outline-2 focus-visible:outline-primary">
          <Menu aria-hidden className="size-5" />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/40" />
        <Dialog.Content className="fixed inset-y-0 start-0 z-[71] w-[min(18rem,85vw)] overflow-y-auto border-e bg-sidebar p-4 shadow-xl" aria-describedby={undefined}>
          <Dialog.Title className="sr-only">{t("nav.menu")}</Dialog.Title>
          <Dialog.Close asChild>
            <button type="button" aria-label={t("nav.close")} className="absolute end-3 top-4 grid size-8 place-items-center rounded-lg hover:bg-accent"><X aria-hidden className="size-4" /></button>
          </Dialog.Close>
          <Sidebar onNavigate={() => setOpen(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function TopBar() {
  const focusSearch = useToolSearch();
  const t = useT();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
      if ((e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey)) {
        e.preventDefault();
        focusSearch();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focusSearch]);
  // Home and All Tools have their own large search box.
  const path = useRouterState({ select: (s) => s.location.pathname });
  const ownSearch = path === "/" || path === "/tools";
  return (
    <header className="sticky top-0 z-50 border-b bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75">
      <div className="flex items-center gap-2 px-3 py-2.5 sm:px-6">
        <MobileMenu />
        <span className="lg:hidden"><Logo compact /></span>
        <PrimaryNavigation />
        <div className="ms-auto flex items-center gap-1.5 sm:gap-2">
          <span className="hidden items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-sm font-semibold text-emerald-900 min-[1400px]:inline-flex dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"><span aria-hidden className="size-2 rounded-full bg-emerald-600" />{t("badge.local")}</span>
          <LanguagePicker />
          <a href={brand.ownerXUrl} target="_blank" rel="noopener noreferrer" aria-label={t("support.link")} title={t("support.link")} className="grid size-11 shrink-0 place-items-center rounded-full text-primary hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-primary"><HandHeart aria-hidden className="size-5" /></a>
          <ThemeToggle />
        </div>
      </div>
      {!ownSearch && <div className="hidden max-w-2xl px-3 pb-2.5 sm:px-6 md:block"><GlobalSearch /></div>}
    </header>
  );
}
