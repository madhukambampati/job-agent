import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { availableTools, CATEGORY_LABELS, searchTools, type ToolCategory, type ToolEntry } from "@platform/core";
import { useLocale, useT } from "@/i18n";
import { brand, registry, usePageTitle } from "@/lib/site";

export const Route = createFileRoute("/")({
  component: Home,
});

function ToolCard({ tool }: { tool: ToolEntry }) {
  const t = useT();
  return (
    <li>
      <Link to={tool.route} className="group flex h-full flex-col rounded-2xl border bg-card p-4 transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-primary">
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{t(`category.${tool.category}`)}</span>
        <span lang="en" className="mt-1 font-semibold group-hover:text-primary">{tool.name}</span>
        <span lang="en" className="mt-1 text-sm text-muted-foreground">{tool.description}</span>
        <span className="mt-auto pt-3 text-xs text-muted-foreground">{tool.offline ? `${t("home.offline")} · ` : ""}{tool.privacy === "local-only" ? t("home.localOnly") : t("home.publicData")}</span>
      </Link>
    </li>
  );
}

function Home() {
  const t = useT();
  const { locale } = useLocale();
  const tagline = brand.customTagline ? brand.tagline : t("brand.tagline");
  usePageTitle(undefined, tagline);
  const [query, setQuery] = useState("");
  const tools = useMemo(() => availableTools(registry), []);
  const results = useMemo(() => searchTools(tools, query), [tools, query]);
  const byCategory = useMemo(() => {
    const map = new Map<ToolCategory, ToolEntry[]>();
    for (const t of tools) map.set(t.category, [...(map.get(t.category) ?? []), t]);
    return [...map.entries()].sort(([a], [b]) => Object.keys(CATEGORY_LABELS).indexOf(a) - Object.keys(CATEGORY_LABELS).indexOf(b));
  }, [tools]);

  return (
    <div>
      <section className="bg-[#101525] text-white">
        <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16">
          <h1 className="max-w-3xl font-display text-4xl font-semibold leading-tight tracking-tight sm:text-6xl">{tagline}</h1>
          <p className="mt-4 max-w-2xl text-lg text-white/90">{t("brand.philosophy")} {t("home.promise")}</p>
          <form role="search" className="mt-8 max-w-2xl" onSubmit={(e) => e.preventDefault()}>
            <label htmlFor="tool-search" className="sr-only">{t("home.searchLabel")}</label>
            <input
              id="tool-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("home.searchPlaceholder")}
              className="w-full rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-base text-white placeholder:text-white/60 focus-visible:outline-2 focus-visible:outline-lime-300"
            />
          </form>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
        {query.trim() ? (
          <section aria-labelledby="results-heading">
            <h2 id="results-heading" className="mb-3 text-lg font-semibold" aria-live="polite">
              {results.length ? t("home.found", { count: results.length }) : t("home.noMatch", { query })}
            </h2>
            {results.length > 0 && <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{results.map((t) => <ToolCard key={t.id} tool={t} />)}</ul>}
          </section>
        ) : (
          byCategory.map(([cat, list]) => (
            <section key={cat} aria-labelledby={`cat-${cat}`} className="mb-8">
              <h2 id={`cat-${cat}`} className="mb-3 text-lg font-semibold">{t(`category.${cat}`)}</h2>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{list.map((t) => <ToolCard key={t.id} tool={t} />)}</ul>
            </section>
          ))
        )}
        <p className="mt-10 max-w-3xl text-sm text-muted-foreground">
          {t("home.earlyBuild", { count: tools.length })}
          {locale !== "en" && <> {t("home.toolsInEnglish")}</>}
        </p>
      </div>
    </div>
  );
}
