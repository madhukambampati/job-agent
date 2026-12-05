import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { availableTools, CATEGORY_LABELS, searchTools, type ToolCategory, type ToolEntry } from "@platform/core";
import { brand, registry, usePageTitle } from "@/lib/site";

export const Route = createFileRoute("/")({
  component: Home,
});

function ToolCard({ tool }: { tool: ToolEntry }) {
  return (
    <li>
      <Link to={tool.route} className="group flex h-full flex-col rounded-2xl border bg-card p-4 transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-primary">
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{CATEGORY_LABELS[tool.category]}</span>
        <span className="mt-1 font-semibold group-hover:text-primary">{tool.name}</span>
        <span className="mt-1 text-sm text-muted-foreground">{tool.description}</span>
        <span className="mt-auto pt-3 text-xs text-muted-foreground">{tool.offline ? "Works offline once loaded · " : ""}{tool.privacy === "local-only" ? "Nothing uploaded" : "Uses public data only"}</span>
      </Link>
    </li>
  );
}

function Home() {
  usePageTitle();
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
          <h1 className="max-w-3xl font-display text-4xl font-semibold leading-tight tracking-tight sm:text-6xl">{brand.tagline}</h1>
          <p className="mt-4 max-w-2xl text-lg text-white/90">{brand.philosophy} No account, no subscription, no watermarks. Your files and text stay in your browser.</p>
          <form role="search" className="mt-8 max-w-2xl" onSubmit={(e) => e.preventDefault()}>
            <label htmlFor="tool-search" className="sr-only">Search tools</label>
            <input
              id="tool-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tools, e.g. invoice, regex, markdown"
              className="w-full rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-base text-white placeholder:text-white/60 focus-visible:outline-2 focus-visible:outline-lime-300"
            />
          </form>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
        {query.trim() ? (
          <section aria-labelledby="results-heading">
            <h2 id="results-heading" className="mb-3 text-lg font-semibold" aria-live="polite">
              {results.length ? `${results.length} tool${results.length === 1 ? "" : "s"} found` : `No tools match “${query}”`}
            </h2>
            {results.length > 0 && <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{results.map((t) => <ToolCard key={t.id} tool={t} />)}</ul>}
          </section>
        ) : (
          byCategory.map(([cat, list]) => (
            <section key={cat} aria-labelledby={`cat-${cat}`} className="mb-8">
              <h2 id={`cat-${cat}`} className="mb-3 text-lg font-semibold">{CATEGORY_LABELS[cat]}</h2>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{list.map((t) => <ToolCard key={t.id} tool={t} />)}</ul>
            </section>
          ))
        )}
        <p className="mt-10 max-w-3xl text-sm text-muted-foreground">
          This is an early build with {tools.length} working tools. More are being built, and a tool is listed only once it works and has been tested.
        </p>
      </div>
    </div>
  );
}
