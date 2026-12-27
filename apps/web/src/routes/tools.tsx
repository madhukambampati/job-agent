import QuickArt, { hasQuickArt } from "@/components/home/QuickArt";
import { actionIcons } from "@/components/ActionIcon";
import horizon from "@/components/home/horizon.webp";
import { ToolLink } from "@/components/ToolLink";
import { keepForOffline } from "@/lib/offline";
import { useSearchTools, useToolQuery, setToolQuery } from "@/lib/tool-search";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Check, ChevronDown, ChevronRight, LayoutGrid, Search, WifiOff, Lock, Globe } from "lucide-react";
import { searchTools, suggestSearch, type ToolEntry } from "@platform/core";
import { useLocale, useT } from "@/i18n";
import { brand, usePageTitle } from "@/lib/site";
import { GROUPS, groupById, groupOf } from "@/lib/catalog";
import { ToolText, useToolText } from "@platform/ui";

type ToolsSearch = { group?: string; q?: string; sort?: "name" | "category" };

export const Route = createFileRoute("/tools")({
  validateSearch: (s: Record<string, unknown>): ToolsSearch => ({
    group: typeof s.group === "string" && groupById(s.group) ? s.group : undefined,
    q: typeof s.q === "string" && s.q.trim() ? s.q.slice(0, 200) : undefined,
    sort: s.sort === "name" || s.sort === "category" ? s.sort : undefined,
  }),
  component: AllTools,
});

function ToolCard({ tool, variants = [] }: { tool: ToolEntry; variants?: ToolEntry[] }) {
  const t = useT();
  const tx = useToolText();
  const g = groupOf(tool);
  const Icon = actionIcons[tool.id] ?? g?.icon;
  const [expanded, setExpanded] = useState(false);
  const external = tool.id === "techvisual";
  return (
    <li className="flex min-w-0 flex-col rounded-2xl border bg-card shadow-sm transition hover:border-primary/50 hover:shadow-md focus-within:border-primary">
      <ToolLink to={tool.route} data-tool-result className="group relative flex min-w-0 flex-1 flex-col gap-3 rounded-2xl p-4 focus-visible:outline-2 focus-visible:outline-primary sm:p-5 [&>svg]:absolute [&>svg]:end-4 [&>svg]:top-8">
        <span className={`flex items-center gap-3 ${external ? "pe-6" : ""}`}>
          {hasQuickArt(tool.id) ? <span aria-hidden className="size-11 shrink-0"><QuickArt id={tool.id} /></span> : g && Icon && <span aria-hidden className={`grid size-11 shrink-0 place-items-center rounded-xl ${g.tone}`}><Icon className="size-5" /></span>}
          <span data-tool-name className="min-w-0 flex-1 text-base font-semibold leading-snug wrap-anywhere group-hover:text-primary"><ToolText text={tool.name} /></span>
          {!external && <ArrowRight aria-hidden className="size-4 shrink-0 text-muted-foreground transition group-hover:text-primary ltr:group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />}
        </span>
        <span className="text-sm leading-relaxed wrap-anywhere text-muted-foreground">{external ? t("home.pathLearn") : <ToolText text={tool.description} />}</span>
        {!external && <span className="mt-auto flex flex-wrap gap-x-4 gap-y-2 border-t pt-3 text-xs text-muted-foreground">
          {tool.offline && <span className="inline-flex items-center gap-1.5"><WifiOff aria-hidden className="size-3.5 shrink-0 text-primary" />{t("home.offline")}</span>}
          <span className="inline-flex items-center gap-1.5">
            {tool.privacy === "local-only" ? <Lock aria-hidden className="size-3.5 shrink-0 text-primary" /> : <Globe aria-hidden className="size-3.5 shrink-0 text-primary" />}
            {tool.privacy === "local-only" ? t("home.localOnly") : t("home.publicData")}
          </span>
        </span>}
      </ToolLink>
      {external && (
        <Link to={tool.route} className="mx-4 mb-2 inline-flex min-h-11 items-center gap-2 border-t text-sm font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary">
          <WifiOff aria-hidden className="size-4 shrink-0" /> {brand.name} · {t("nav.techvisual")} · {t("home.offline")}
        </Link>
      )}
      {variants.length > 0 && (
        <div className="mx-4 mb-4 rounded-xl bg-muted p-2 sm:mx-5">
          {variants.length > 4 && <button type="button" aria-expanded={expanded} aria-controls={"shortcuts-" + tool.id}
            className="mb-1 flex min-h-9 w-full items-center justify-between gap-2 rounded-lg px-1.5 text-start text-xs font-semibold text-primary hover:bg-card focus-visible:outline-2 focus-visible:outline-primary"
            onClick={() => setExpanded(!expanded)}>
            {t(expanded ? "tools.lessShortcuts" : "tools.allShortcuts", { count: variants.length })}
            <ChevronDown aria-hidden className={expanded ? "size-4 rotate-180" : "size-4"} />
          </button>}
          <ul id={"shortcuts-" + tool.id} aria-label={t("home.shortcuts", { name: tx(tool.name) })}
            className={"flex flex-wrap gap-1.5 " + (expanded || variants.length <= 4 ? "" : "max-h-[7.5rem] overflow-y-auto")}>
            {variants.map((v) => (
              <li key={v.id} className="min-w-0">
                <Link to={v.route} className="inline-flex min-h-9 max-w-full items-center rounded-lg border bg-card px-2.5 py-1 text-xs font-medium wrap-anywhere hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"><ToolText text={v.name} /></Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}

function AllTools() {
  const t = useT();
  const { locale } = useLocale();
  const { group, q: shared, sort } = Route.useSearch();
  const q = useToolQuery();
  useLayoutEffect(() => keepForOffline(horizon), []);
  useLayoutEffect(() => { if (shared) setToolQuery(shared); }, [shared]);
  useLayoutEffect(() => () => setToolQuery(""), []);
  const searchInput = useRef<HTMLInputElement>(null);
  const resultList = useRef<HTMLUListElement>(null);
  const navigate = useNavigate({ from: "/tools" });
  const tools = useSearchTools();
  const tx = useToolText();
  const variants = useMemo(() => {
    const map = new Map<string, ToolEntry[]>();
    for (const x of tools) if (x.variantOf) map.set(x.variantOf, [...(map.get(x.variantOf) ?? []), x]);
    return map;
  }, [tools]);
  const g = groupById(group);
  const title = t(g?.title ?? "tools.title");
  usePageTitle(title);
  const results = useMemo(() => {
    const base = q.trim() ? searchTools(tools, q) : tools.filter((x) => !x.variantOf);
    const filtered = g ? base.filter((x) => g.match!(x)) : base;
    if (sort === "name") return [...filtered].sort((a, b) => tx(a.name).localeCompare(tx(b.name), locale));
    if (sort === "category") return [...filtered].sort((a, b) => (groupOf(a)?.id ?? "").localeCompare(groupOf(b)?.id ?? "") || tx(a.name).localeCompare(tx(b.name), locale));
    return filtered;
  }, [tools, q, g, sort, locale, tx]);
  const resultLinks = () => Array.from(resultList.current?.querySelectorAll<HTMLAnchorElement>("a[data-tool-result]") ?? []);
  const suggestion = useMemo(() => q.trim().length > 2 ? suggestSearch(tools, q) : null, [q, tools]);
  const live = GROUPS.filter((x) => !x.soon);
  const HeadingIcon = g?.icon ?? LayoutGrid;
  const [expanded, setExpanded] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const chip = (on: boolean) => `inline-flex min-h-11 max-w-full items-center justify-center wrap-anywhere gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary ${on ? "border-primary bg-primary text-primary-foreground shadow-sm" : "bg-card hover:border-primary/60 hover:bg-accent"}`;
  // Keep the selected group in view even when the rest of the directory is folded.
  const pinned = live.filter(x => ["image", "pdf"].includes(x.id) || x === g);
  const others = live.filter(x => !pinned.includes(x));
  const filter = (x: (typeof live)[number]) => {
    const active = g?.id === x.id;
    const Icon = x.icon;
    return <li key={x.id} className="min-w-0">
      <Link to="/tools" search={(p) => ({ ...p, group: x.id })} onClick={(event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        // The selected link moves out of the disclosure. Keep keyboard focus on its trigger.
        if (!pinned.includes(x)) toggle.current?.focus();
        setExpanded(false);
      }} className={chip(active)} aria-current={active ? "true" : undefined}>
        {active ? <Check aria-hidden className="size-4 shrink-0" /> : <Icon aria-hidden className="hidden size-4 shrink-0 text-primary sm:block" />}
        {t(x.title)}
      </Link>
    </li>;
  };

  return (
    <div className="mx-auto max-w-[96rem] space-y-5 px-4 py-6 sm:px-6 lg:py-8">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <Link to="/" className="hover:text-foreground hover:underline">{t("crumb.home")}</Link>
        <ChevronRight aria-hidden className="size-3.5 rtl:rotate-180" />
        {t("tools.title")}
      </nav>
      <header
        className="grid items-center gap-5 rounded-2xl border border-sidebar-border bg-navy bg-cover bg-right p-5 text-sidebar-foreground shadow-sm sm:bg-center sm:p-7 xl:grid-cols-2"
        style={{ backgroundImage: `linear-gradient(rgb(8 22 47 / .67), rgb(8 22 47 / .74)), url("${horizon}")` }}
      >
        <div className="flex min-w-0 items-start gap-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-warning text-warning-foreground sm:size-12" aria-hidden>
            <HeadingIcon className="size-6" />
          </span>
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-semibold tracking-tight wrap-anywhere sm:text-4xl">{title}</h1>
            <p className="mt-2 max-w-md text-sm leading-relaxed">{g ? t(g.blurb) : t("home.quickToolsIntro")}</p>
          </div>
        </div>
        <div className="min-w-0">
          <form role="search" className="relative" onSubmit={(e) => e.preventDefault()}>
            <label htmlFor="tool-search" className="sr-only">{t("home.searchLabel")}</label>
            <Search aria-hidden className="pointer-events-none absolute start-4 top-1/2 size-5 -translate-y-1/2 text-primary" />
            <input ref={searchInput} id="tool-search" type="search" autoFocus={Boolean(q)} value={q} placeholder={t("home.searchLabel")} aria-describedby="tool-search-help"
              autoComplete="off" spellCheck={false} maxLength={200} onChange={(e) => setToolQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  const links = resultLinks();
                  if (links.length) { e.preventDefault(); (e.key === "ArrowDown" ? links[0] : links.at(-1))?.focus(); }
                }
              }}
              className="h-14 w-full rounded-xl border bg-card ps-12 pe-4 text-base text-foreground shadow-sm placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-sidebar-ring" />
          </form>
          <p id="tool-search-help" className="mt-2 text-xs leading-relaxed">{t("tools.searchHelp")}</p>
        </div>
      </header>
      <ul aria-label={t("nav.quickTools")} className="flex flex-wrap items-center gap-2">
        <li>
          <Link to="/tools" search={(p) => ({ ...p, group: undefined })} onClick={() => setExpanded(false)} className={chip(!g)} aria-current={!g ? "true" : undefined}>
            {!g && <Check aria-hidden className="size-4 shrink-0" />}{t("tools.all")}
          </Link>
        </li>
        {pinned.map(filter)}
        <li className="min-w-0">
          <button ref={toggle} type="button" aria-expanded={expanded} aria-controls="directory-groups" onClick={() => setExpanded(!expanded)} className={chip(false)}>
            {t("home.quickTools")}<ChevronDown aria-hidden className={`size-4 shrink-0 transition-transform ${expanded ? "rotate-180" : ""}`} />
          </button>
        </li>
      </ul>
      <ul id="directory-groups" aria-label={t("home.quickTools")} className={expanded ? "flex flex-wrap gap-2 rounded-2xl border bg-muted p-3" : "hidden"}>
        {others.map(filter)}
      </ul>
      <section aria-labelledby="results-heading">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b pb-4">
          <h2 id="results-heading" className="min-w-0 text-xl font-semibold tracking-tight wrap-anywhere" aria-live="polite">
            {results.length ? t("home.found", { count: results.length }) : t("home.noMatch", { query: q })}
          </h2>
          <label className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">{t("tools.sort")}</span>
            <select value={sort ?? ""} className="min-h-11 min-w-0 rounded-lg border bg-card px-3" onChange={(e) => void navigate({ search: (p) => ({ ...p, sort: e.target.value === "name" || e.target.value === "category" ? e.target.value : undefined }), replace: true })}>
              <option value="">{t("tools.defaultSort")}</option><option value="name">{t("tools.nameSort")}</option><option value="category">{t("tools.categorySort")}</option>
            </select>
          </label>
        </div>
        {suggestion && <button type="button" onClick={() => setToolQuery(suggestion)} className="mb-3 inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold text-primary underline">{t("search.didYouMean", { query: suggestion })}</button>}
        {!results.length && <div className="mb-4 space-y-2 rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">{t("search.empty")}</p><ul className="flex flex-wrap gap-2">{["merge-pdf", "image-converter", "invoice-generator"].map(id => { const tool = tools.find(x => x.id === id)!; return <li key={id}><Link to={tool.route} className="inline-flex min-h-11 items-center rounded-lg border px-3 text-sm hover:bg-accent"><ToolText text={tool.name} /></Link></li>; })}</ul></div>}
        {!results.length && /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(q) && <p role="note" className="mb-3 text-sm">{t("home.tryEnglish")}</p>}
        <ul ref={resultList} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" onKeyDown={(e) => {
          if (e.key === "Escape") { e.preventDefault(); searchInput.current?.focus(); return; }
          if (!(e.target instanceof Element) || !e.target.closest("a[data-tool-result]")) return;
          const links = resultLinks(), at = links.indexOf(e.target.closest("a[data-tool-result]") as HTMLAnchorElement);
          if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); links[Math.max(0, Math.min(links.length - 1, at + (e.key === "ArrowDown" ? 1 : -1)))]?.focus(); }
        }}>
          {results.map((x) => <ToolCard key={x.id} tool={x} variants={q.trim() ? [] : variants.get(x.id)} />)}
        </ul>
      </section>
      {locale !== "en" && <p className="text-sm text-muted-foreground">{t("home.toolsInEnglish")}</p>}
    </div>
  );
}
