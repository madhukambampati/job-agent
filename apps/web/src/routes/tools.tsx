import { ToolLink } from "@/components/ToolLink";
import { useSearchTools, useToolQuery, setToolQuery } from "@/lib/tool-search";
import { useLayoutEffect, useMemo, useRef } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Search, WifiOff, Lock, Globe } from "lucide-react";
import { searchTools, suggestSearch, type ToolEntry } from "@platform/core";
import { useLocale, useT } from "@/i18n";
import { usePageTitle } from "@/lib/site";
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
  const Icon = g?.icon;
  const external = tool.id === "techvisual";
  return (
    <li className="flex h-full flex-col rounded-xl border bg-card shadow-sm transition hover:border-primary/50 hover:shadow-md">
      <ToolLink to={tool.route} data-tool-result className="group flex flex-1 items-start gap-3 rounded-xl p-4 focus-visible:outline-2 focus-visible:outline-primary">
        {g && Icon && <span aria-hidden className={`grid size-10 shrink-0 place-items-center rounded-lg ${g.tone}`}><Icon className="size-5" /></span>}
        <span className="flex min-w-0 flex-1 flex-col">
          <span data-tool-name className="font-semibold group-hover:text-primary"><ToolText text={tool.name} /></span>
          <span className="mt-1 text-sm text-muted-foreground">{external ? t("home.pathLearn") : <ToolText text={tool.description} />}</span>
          {!external && <span className="mt-auto flex flex-wrap gap-x-3 gap-y-1 pt-3 text-xs text-muted-foreground">
            {tool.offline && <span className="inline-flex items-center gap-1"><WifiOff aria-hidden className="size-3.5" />{t("home.offline")}</span>}
            <span className="inline-flex items-center gap-1">{tool.privacy === "local-only" ? <Lock aria-hidden className="size-3.5" /> : <Globe aria-hidden className="size-3.5" />}{tool.privacy === "local-only" ? t("home.localOnly") : t("home.publicData")}</span>
          </span>}
        </span>
        {!external && <ArrowRight aria-hidden className="mt-1 size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary" />}
      </ToolLink>
      {external && (
        <Link to={tool.route} className="mx-4 mb-2 inline-flex min-h-11 items-center gap-2 rounded-lg border-t text-sm font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary">
          <WifiOff aria-hidden className="size-4 shrink-0" /> Toolkit · {t("nav.techvisual")} · {t("home.offline")}
        </Link>
      )}
      {variants.length > 0 && (
        <ul aria-label={t("home.shortcuts", { name: tx(tool.name) })} className="flex flex-wrap gap-1.5 px-4 pb-4">
          {variants.map((v) => (
            <li key={v.id}>
              <Link to={v.route} className="inline-block rounded-full border px-2.5 py-1 text-xs font-medium hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-primary"><ToolText text={v.name} /></Link>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function AllTools() {
  const t = useT();
  const { locale } = useLocale();
  usePageTitle(t("tools.title"));
  const { group, q: shared, sort } = Route.useSearch();
  const q = useToolQuery();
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
  const chip = (on: boolean) => `inline-block rounded-full border px-3 py-1.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-primary ${on ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary/60"}`;

  return (
    <div className="mx-auto max-w-[96rem] space-y-5 px-4 py-6 sm:px-6 lg:py-8">
      <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
        <Link to="/" className="hover:text-foreground hover:underline">{t("crumb.home")}</Link> <span aria-hidden>›</span> {t("tools.title")}
      </nav>
      <header>
        <h1 className="font-display text-3xl font-semibold tracking-tight">{g ? t(g.title) : t("tools.title")}</h1>
        <p className="mt-1 text-muted-foreground">{g ? t(g.blurb) : t("tools.intro")}</p>
      </header>
      <form role="search" className="relative max-w-2xl" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor="tool-search" className="sr-only">{t("home.searchLabel")}</label>
        <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
        <input ref={searchInput} id="tool-search" type="search" autoFocus={Boolean(q)} value={q} placeholder={t("home.searchPlaceholder")} aria-describedby="tool-search-help"
          autoComplete="off" spellCheck={false} maxLength={200} onChange={(e) => setToolQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              const links = resultLinks();
              if (links.length) { e.preventDefault(); (e.key === "ArrowDown" ? links[0] : links.at(-1))?.focus(); }
            }
          }}
          className="h-12 w-full rounded-xl border bg-card ps-11 pe-4 text-base shadow-sm placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-primary" />
      </form>
      <p id="tool-search-help" className="text-sm text-muted-foreground">{t("tools.searchHelp")}</p>
      <ul aria-label={t("nav.quickTools")} className="flex flex-wrap gap-2">
        <li><Link to="/tools" search={(p) => ({ ...p, group: undefined })} className={chip(!g)} aria-current={!g ? "true" : undefined}>{t("tools.all")}</Link></li>
        {live.map((x) => (
          <li key={x.id}><Link to="/tools" search={(p) => ({ ...p, group: x.id })} className={chip(g?.id === x.id)} aria-current={g?.id === x.id ? "true" : undefined}>{t(x.title)}</Link></li>
        ))}
      </ul>
      <section aria-labelledby="results-heading">
        <label className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <span>{t("tools.sort")}</span>
          <select value={sort ?? ""} className="min-h-11 rounded-lg border bg-card px-3" onChange={(e) => void navigate({ search: (p) => ({ ...p, sort: e.target.value === "name" || e.target.value === "category" ? e.target.value : undefined }), replace: true })}>
            <option value="">{t("tools.defaultSort")}</option><option value="name">{t("tools.nameSort")}</option><option value="category">{t("tools.categorySort")}</option>
          </select>
        </label>
        <h2 id="results-heading" className="mb-3 text-lg font-semibold" aria-live="polite">
          {results.length ? t("home.found", { count: results.length }) : t("home.noMatch", { query: q })}
        </h2>
        {suggestion && <button type="button" onClick={() => setToolQuery(suggestion)} className="mb-3 inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold text-primary underline">{t("search.didYouMean", { query: suggestion })}</button>}
        {!results.length && <div className="mb-4 space-y-2 rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">{t("search.empty")}</p><ul className="flex flex-wrap gap-2">{["merge-pdf", "image-converter", "invoice-generator"].map(id => { const tool = tools.find(x => x.id === id)!; return <li key={id}><Link to={tool.route} className="inline-flex min-h-11 items-center rounded-lg border px-3 text-sm hover:bg-accent"><ToolText text={tool.name} /></Link></li>; })}</ul></div>}
        {!results.length && /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(q) && <p role="note" className="mb-3 text-sm">{t("home.tryEnglish")}</p>}
        <ul ref={resultList} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" onKeyDown={(e) => {
          if (!(e.target instanceof Element) || !e.target.closest("a[data-tool-result]")) return;
          const links = resultLinks(), at = links.indexOf(e.target.closest("a[data-tool-result]") as HTMLAnchorElement);
          if (e.key === "Escape") { e.preventDefault(); searchInput.current?.focus(); }
          if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); links[Math.max(0, Math.min(links.length - 1, at + (e.key === "ArrowDown" ? 1 : -1)))]?.focus(); }
        }}>
          {results.map((x) => <ToolCard key={x.id} tool={x} variants={q.trim() ? [] : variants.get(x.id)} />)}
        </ul>
      </section>
      {locale !== "en" && <p className="text-sm text-muted-foreground">{t("home.toolsInEnglish")}</p>}
    </div>
  );
}
