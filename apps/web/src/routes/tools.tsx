import { useMemo } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Search, WifiOff, Lock, Globe } from "lucide-react";
import { availableTools, searchTools, type ToolEntry } from "@platform/core";
import { useLocale, useT } from "@/i18n";
import { registry, usePageTitle } from "@/lib/site";
import { GROUPS, groupById, groupOf } from "@/lib/catalog";

type ToolsSearch = { group?: string; q?: string };

export const Route = createFileRoute("/tools")({
  validateSearch: (s: Record<string, unknown>): ToolsSearch => ({
    group: typeof s.group === "string" && groupById(s.group) ? s.group : undefined,
    q: typeof s.q === "string" && s.q.trim() ? s.q.slice(0, 200) : undefined,
  }),
  component: AllTools,
});

function ToolCard({ tool, variants = [] }: { tool: ToolEntry; variants?: ToolEntry[] }) {
  const t = useT();
  const g = groupOf(tool);
  const Icon = g?.icon;
  return (
    <li className="flex h-full flex-col rounded-xl border bg-card shadow-sm transition hover:border-primary/50 hover:shadow-md">
      <Link to={tool.route} className="group flex flex-1 items-start gap-3 rounded-xl p-4 focus-visible:outline-2 focus-visible:outline-primary">
        {g && Icon && <span aria-hidden className={`grid size-10 shrink-0 place-items-center rounded-lg ${g.tone}`}><Icon className="size-5" /></span>}
        <span className="flex min-w-0 flex-1 flex-col">
          <span lang="en" className="font-semibold group-hover:text-primary">{tool.name}</span>
          <span lang="en" className="mt-1 text-sm text-muted-foreground">{tool.description}</span>
          <span className="mt-auto flex flex-wrap gap-x-3 gap-y-1 pt-3 text-xs text-muted-foreground">
            {tool.offline && <span className="inline-flex items-center gap-1"><WifiOff aria-hidden className="size-3.5" />{t("home.offline")}</span>}
            <span className="inline-flex items-center gap-1">{tool.privacy === "local-only" ? <Lock aria-hidden className="size-3.5" /> : <Globe aria-hidden className="size-3.5" />}{tool.privacy === "local-only" ? t("home.localOnly") : t("home.publicData")}</span>
          </span>
        </span>
        <ArrowRight aria-hidden className="mt-1 size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary" />
      </Link>
      {variants.length > 0 && (
        <ul aria-label={t("home.shortcuts", { name: tool.name })} className="flex flex-wrap gap-1.5 px-4 pb-4">
          {variants.map((v) => (
            <li key={v.id}>
              <Link lang="en" to={v.route} className="inline-block rounded-full border px-2.5 py-1 text-xs font-medium hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-primary">{v.name}</Link>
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
  const { group, q = "" } = Route.useSearch();
  const navigate = useNavigate({ from: "/tools" });
  const tools = useMemo(() => availableTools(registry), []);
  const variants = useMemo(() => {
    const map = new Map<string, ToolEntry[]>();
    for (const x of tools) if (x.variantOf) map.set(x.variantOf, [...(map.get(x.variantOf) ?? []), x]);
    return map;
  }, [tools]);
  const g = groupById(group);
  const results = useMemo(() => {
    const base = q.trim() ? searchTools(tools, q) : tools.filter((x) => !x.variantOf);
    return g ? base.filter((x) => g.match!(x)) : base;
  }, [tools, q, g]);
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
        <input id="tool-search" type="search" autoFocus={Boolean(q)} value={q} placeholder={t("home.searchPlaceholder")}
          onChange={(e) => void navigate({ search: (p) => ({ ...p, q: e.target.value || undefined }), replace: true })}
          className="h-12 w-full rounded-xl border bg-card ps-11 pe-4 text-base shadow-sm placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-primary" />
      </form>
      <ul aria-label={t("nav.quickTools")} className="flex flex-wrap gap-2">
        <li><Link to="/tools" search={(p) => ({ ...p, group: undefined })} className={chip(!g)} aria-current={!g ? "true" : undefined}>{t("tools.all")}</Link></li>
        {live.map((x) => (
          <li key={x.id}><Link to="/tools" search={(p) => ({ ...p, group: x.id })} className={chip(g?.id === x.id)} aria-current={g?.id === x.id ? "true" : undefined}>{t(x.title)}</Link></li>
        ))}
      </ul>
      <section aria-labelledby="results-heading">
        <h2 id="results-heading" className="mb-3 text-lg font-semibold" aria-live="polite">
          {results.length ? t("home.found", { count: results.length }) : t("home.noMatch", { query: q })}
        </h2>
        {/* QA audit: a search in another script finds nothing because tool names are English; say so. */}
        {!results.length && /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(q) && <p role="note" className="mb-3 text-sm">{t("home.tryEnglish")}</p>}
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {results.map((x) => <ToolCard key={x.id} tool={x} variants={q.trim() ? [] : variants.get(x.id)} />)}
        </ul>
      </section>
      {locale !== "en" && <p className="text-sm text-muted-foreground">{t("home.toolsInEnglish")}</p>}
    </div>
  );
}
