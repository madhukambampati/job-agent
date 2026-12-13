import { InfoPageHeader } from "@/components/InfoPageHeader";
import { ToolLink } from "@/components/ToolLink";
import { ToolText, useToolText } from "@platform/ui";
import { useState, useSyncExternalStore } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, History, Trash2 } from "lucide-react";
import { availableTools, clearRecent, recentTools, rememberRecent, removeRecent, subscribeUsage, usageVersion } from "@platform/core";
import { useT } from "@/i18n";
import { groupOf } from "@/lib/catalog";
import { registry, usePageDescription, usePageTitle } from "@/lib/site";

export const Route = createFileRoute("/recent")({ component: Recent });

function Recent() {
  const t = useT(), tx = useToolText();
  usePageTitle(t("recent.title"));
  usePageDescription(t("recent.private"));
  useSyncExternalStore(subscribeUsage, usageVersion, () => 0);
  const [notice, setNotice] = useState("");
  const byId = new Map(availableTools(registry).map((tool) => [tool.id, tool]));
  const tools = recentTools().flatMap((id) => byId.get(id) ?? []);
  return <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
    <InfoPageHeader icon={History} title={t("recent.title")} intro={t(rememberRecent() ? "recent.remembered" : "recent.private")}>
      <Link to="/settings" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary underline underline-offset-4">
        {t("recent.settings")}<ArrowRight aria-hidden className="size-4 shrink-0 rtl:rotate-180" />
      </Link>
    </InfoPageHeader>
    {tools.length ? <>
      <ul className="grid gap-3 sm:grid-cols-2">{tools.map((tool) => {
        const Icon = groupOf(tool)?.icon ?? History;
        return <li key={tool.id} className="flex min-w-0 items-start rounded-2xl border bg-card shadow-sm transition hover:border-primary/50 hover:shadow-md focus-within:border-primary">
          <ToolLink to={tool.route} className="group flex h-full min-w-0 flex-1 items-start gap-3 rounded-2xl p-4 focus-visible:outline-2 focus-visible:outline-primary">
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              <span className="flex items-center gap-3">
                <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground"><Icon className="size-5" /></span>
                <span className="min-w-0 flex-1 font-semibold leading-snug group-hover:text-primary"><ToolText text={tool.name} /></span>
                {tool.id !== "techvisual" && <ArrowRight aria-hidden className="size-4 shrink-0 text-primary rtl:rotate-180" />}
              </span>
              <span className="mt-2 block text-sm leading-relaxed text-muted-foreground">{tool.id === "techvisual" ? t("home.pathLearn") : <ToolText text={tool.description} />}</span>
            </span>
          </ToolLink>
          <button type="button" aria-label={t("recent.remove", { name: tx(tool.name) })} className="m-1 grid size-11 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary" onClick={() => { removeRecent(tool.id); setNotice(t("recent.removed")); }}><Trash2 aria-hidden className="size-4" /></button>
        </li>;
      })}</ul>
      <button type="button" onClick={() => { if (window.confirm(t("recent.confirm"))) { clearRecent(); setNotice(t("recent.cleared")); } }} className="inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary"><Trash2 aria-hidden className="size-4" />{t("recent.clear")}</button>
    </> : <section className="rounded-2xl border bg-card px-5 py-10 text-center shadow-sm">
      <svg aria-hidden viewBox="0 0 128 80" fill="none" className="mx-auto mb-4 h-20 w-32 text-primary">
        <ellipse cx="64" cy="41" rx="55" ry="33" fill="var(--accent)" />
        <g stroke="currentColor" fill="var(--card)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="32" y="14" width="41" height="50" rx="7" transform="rotate(-12 52 39)" />
          <rect x="44" y="9" width="41" height="50" rx="7" />
          <path d="M54 21h16M54 29h21M54 37h9" />
          <circle cx="84" cy="51" r="18" />
          <path d="M84 41v10l7 4" />
        </g>
        <path fill="var(--warning)" d="M103 10l2.5 6.5L112 19l-6.5 2.5L103 28l-2.5-6.5L94 19l6.5-2.5Z" />
      </svg>
      <h2 className="font-display text-xl font-semibold">{t("recent.empty")}</h2>
      <p className="mx-auto mt-2 max-w-lg leading-relaxed text-muted-foreground">{t("recent.start")}</p>
      <Link to="/tools" search={{}} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 py-2 font-semibold text-primary-foreground">{t("nav.browse")}<ArrowRight aria-hidden className="size-4 rtl:rotate-180" /></Link>
    </section>}
    <p role="status" className="text-sm text-muted-foreground">{notice}</p>
  </div>;
}
