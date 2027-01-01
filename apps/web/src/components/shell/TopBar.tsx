import { setToolQuery } from "@/lib/tool-search";
import { ToolLink } from "@/components/ToolLink";
import { ToolText } from "@platform/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { Ban, ChevronDown, Coffee, Droplets, Gift, HardDrive, Languages, Lock, Menu, Moon, PanelLeftClose, PanelLeftOpen, Search, Sun, X } from "lucide-react";
import { LOCALES, type Locale } from "@platform/i18n";
import { trackCoffeeClick, searchTools, suggestSearch } from "@platform/core";
import { useLocale, useT } from "@/i18n";
import { useTheme } from "@/components/theme-provider";
import { Logo, Sidebar } from "./Sidebar";
import { PrimaryNavigation } from "./PrimaryNavigation";
import { useSearchTools, useToolSearch } from "@/lib/tool-search";
import { brand } from "@/lib/site";
import { groupOf } from "@/lib/catalog";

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
    <span className="relative inline-flex h-11 w-[min(5.5rem,42vw)] shrink-0 items-center justify-center gap-1.5 rounded-full border border-border bg-card font-semibold hover:border-primary/30 focus-within:outline-2 focus-within:outline-primary">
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
export function GlobalSearch({ big = false, id = "global-search", placeholder }: { placeholder?: string; big?: boolean; id?: string }) {
  const t = useT();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const [active, setActive] = useState<string>();
  const tools = useSearchTools(big || open || q.length > 0);
  const results = useMemo(() => q.trim().length > 1 ? searchTools(tools, q.slice(0, 200)) : [], [q, tools]);
  const suggestion = useMemo(() => q.trim().length > 2 ? suggestSearch(tools, q.slice(0, 200)) : null, [q, tools]);
  const shown = open && q.trim().length > 1;
  const choices = results.slice(0, 6);
  const expanded = shown && choices.length > 0;
  const optionId = (toolId: string) => `${id}-option-${toolId}`;
  const selected = expanded ? choices.findIndex(tool => tool.id === active) : -1;
  const close = () => { setOpen(false); setActive(undefined); };
  const showAll = (query: string) => {
    setToolQuery(query);
    close();
    setQ("");
    void navigate({ to: "/tools", search: {} });
  };
  return (
    <form role="search" className="relative w-full" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) close(); }} onSubmit={(e) => { e.preventDefault(); showAll(q.trim()); }}>
      <label htmlFor={id} className="sr-only">{t("home.searchLabel")}</label>
      <Search aria-hidden className={`pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground ${big ? "size-5" : "size-4"}`} />
      <input ref={input} id={id} type="search" role="combobox" autoComplete="off" spellCheck={false} value={q} maxLength={200}
        onChange={(e) => { setQ(e.target.value); setActive(undefined); setOpen(true); }} onFocus={() => setOpen(true)}
        placeholder={placeholder ?? t("home.searchPlaceholder")} aria-autocomplete="list" aria-expanded={expanded}
        aria-controls={expanded ? `${id}-options` : undefined}
        aria-activedescendant={selected >= 0 ? optionId(choices[selected]!.id) : undefined}
        onKeyDown={e => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Escape" && shown) { e.preventDefault(); close(); }
          if (e.key === "Enter" && selected >= 0) {
            e.preventDefault();
            document.getElementById(optionId(choices[selected]!.id))?.click();
          }
          if ((e.key === "ArrowDown" || e.key === "ArrowUp") && choices.length) {
            e.preventDefault();
            const step = e.key === "ArrowDown" ? 1 : -1;
            const start = selected < 0 && step < 0 ? choices.length : selected;
            const next = choices[Math.max(0, Math.min(choices.length - 1, start + step))]!.id;
            setOpen(true);
            setActive(next);
            requestAnimationFrame(() => document.getElementById(optionId(next))?.scrollIntoView({ block: "nearest" }));
          }
        }}
        aria-describedby={big ? undefined : `${id}-hint`}
        className={`w-full rounded-xl border bg-card ps-10 pe-4 sm:pe-24 text-foreground shadow-sm placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-primary ${big ? "h-12 text-base sm:h-14" : "h-11 text-sm"}`} />
      {!big && <span id={`${id}-hint`} className="sr-only">{t("nav.searchShortcut")}</span>}
      <kbd aria-hidden className="pointer-events-none absolute end-3 top-1/2 hidden -translate-y-1/2 rounded border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground sm:block">⌘ / Ctrl K</kbd>
      {shown && <div id={`${id}-results`} role="region" aria-label={t("search.live")} className="absolute inset-x-0 top-full z-[55] mt-2 max-h-[60vh] overflow-auto rounded-2xl border bg-popover p-2 text-popover-foreground shadow-lg"
        onMouseDown={e => {
          // WebKit can send focus to <main> before the click, unmounting the results.
          // Keep input focus for primary presses without blocking touch scrolling or Tab.
          if (e.button === 0 && e.target instanceof Element && e.target.closest("a,button")) e.preventDefault();
        }}
        onKeyDown={e => {
          if (e.key === "Escape") { e.preventDefault(); input.current?.focus(); close(); }
        }}>
        <p role="status" className="px-3 py-2 text-xs text-muted-foreground">{t(results.length ? "search.suggestions" : "search.empty", { count: choices.length })}</p>
        {suggestion && <button type="button" className="min-h-11 w-full rounded-lg px-3 py-2 text-start text-sm text-primary underline" onClick={() => { setQ(suggestion); setActive(undefined); input.current?.focus(); }}>{t("search.didYouMean", { query: suggestion })}</button>}
        {expanded && <div role="listbox" id={`${id}-options`} aria-label={t("search.live")}>
          {choices.map(tool => {
            const group = groupOf(tool);
            return <ToolLink key={tool.id} to={tool.route} data-live-result role="option" id={optionId(tool.id)}
              tabIndex={-1} aria-selected={active === tool.id} onClick={() => { close(); setQ(""); }}
              className="flex min-h-14 items-center justify-between gap-3 rounded-xl px-3 py-2 hover:bg-accent aria-selected:bg-accent aria-selected:outline-2 aria-selected:outline-primary">
              <span className="text-sm font-semibold"><ToolText text={tool.name} /></span>
              {group && <span className="text-end text-xs text-muted-foreground">{t(group.title)}</span>}
            </ToolLink>;
          })}
        </div>}
        {!results.length && <div className="flex flex-wrap gap-2 px-3 py-2">{["merge-pdf", "image-converter", "invoice-generator"].map(id => { const tool = tools.find(x => x.id === id)!; return <Link key={id} to={tool.route} className="inline-flex min-h-11 items-center rounded-lg border px-3 py-2 text-sm hover:bg-accent"><ToolText text={tool.name} /></Link>; })}</div>}
        <button type="button" onClick={() => showAll(results.length ? q.trim() : "")} className="mt-1 flex min-h-11 items-center rounded-xl bg-accent px-3 py-2 text-sm font-semibold text-accent-foreground">{results.length ? t("search.all", { count: results.length }) : t("search.browse")}</button>
      </div>}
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

// A native modal keeps focus inside the drawer, supports Escape and works offline.
// Mount the second sidebar only when needed, including on a first offline visit.
function MobileMenu({ desktop }: { desktop: boolean }) {
  const t = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const path = useRouterState({ select: (s) => s.location.href });
  useEffect(() => { dialog.current?.close(); }, [path]);
  useEffect(() => {
    if (!open) return;
    const el = dialog.current!;
    const wide = window.matchMedia("(min-width: 64rem)");
    const close = () => el.close();
    wide.addEventListener("change", close);
    el.showModal();
    return () => wide.removeEventListener("change", close);
  }, [open]);
  return <>
    <button type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}
      aria-label={t("nav.menu")} className={`grid size-11 shrink-0 place-items-center rounded-xl border bg-card focus-visible:outline-2 focus-visible:outline-primary ${desktop ? "" : "lg:hidden"}`}>
      <Menu aria-hidden className="size-5" />
    </button>
    <dialog ref={dialog} aria-label={t("nav.menu")} onClose={() => setOpen(false)}
      onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
      className="mobile-menu fixed inset-y-0 start-0 m-0 h-dvh max-h-none w-[min(18rem,85vw)] overflow-y-auto overscroll-contain border-e bg-sidebar p-0 text-foreground shadow-xl backdrop:bg-black/40">
      {open && <div className="min-h-full p-4">
        <button type="button" onClick={() => dialog.current?.close()} aria-label={t("nav.close")}
          className="absolute end-2 top-3 grid size-11 place-items-center rounded-lg hover:bg-accent"><X aria-hidden className="size-4" /></button>
        <Sidebar onNavigate={() => dialog.current?.close()} />
      </div>}
    </dialog>
  </>;
}

export function TopBar({ collapsed = false, onToggleSidebar }: { collapsed?: boolean; onToggleSidebar?: () => void }) {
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
    <header className={`site-top sticky top-0 z-50 border-b ${path === "/" ? "home-top" : ""}`}>
      <div className="flex flex-wrap items-center gap-2 px-3 py-2.5 sm:px-6 xl:gap-4 xl:px-8">
        <MobileMenu desktop={path === "/"} />
        {onToggleSidebar && <button type="button" onClick={onToggleSidebar} aria-label={t(collapsed ? "nav.expand" : "nav.collapse")} aria-controls="desktop-sidebar" aria-expanded={!collapsed} className="hidden size-11 shrink-0 place-items-center rounded-xl border bg-card hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary lg:grid">{collapsed ? <PanelLeftOpen aria-hidden className="size-5" /> : <PanelLeftClose aria-hidden className="size-5" />}</button>}
        <span className={collapsed ? "" : "lg:hidden"}><Logo compact /></span>
        <PrimaryNavigation />
        {!ownSearch && <div className="mast-search hidden md:block"><GlobalSearch /></div>}
        <div className="mast-controls ms-auto flex max-w-full flex-wrap items-center gap-1.5 sm:gap-2">
          {path === "/tools" && <span className="hidden items-center gap-1.5 rounded-xl border border-border bg-accent px-2.5 py-2 text-sm font-semibold text-accent-foreground min-[1400px]:inline-flex"><span aria-hidden className="size-2 rounded-full bg-primary" />{t("badge.local")}</span>}
          <LanguagePicker />
          <a href={brand.supportUrl} onClick={event => trackCoffeeClick(event.nativeEvent)} target="_blank" rel="noopener noreferrer" aria-label={t("support.link")} title={t("support.link")} className="grid size-11 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-950 hover:bg-amber-200 focus-visible:outline-2 focus-visible:outline-primary"><Coffee aria-hidden className="size-5" /></a>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
