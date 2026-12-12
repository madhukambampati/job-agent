import { ToolLink } from "@/components/ToolLink";
import { ToolText, useToolText } from "@platform/ui";
import { useState, useSyncExternalStore } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, History, Trash2 } from "lucide-react";
import { availableTools, clearRecent, recentTools, rememberRecent, removeRecent, subscribeUsage, usageVersion } from "@platform/core";
import { useT } from "@/i18n";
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
  return <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6">
    <header>
      <h1 className="flex items-center gap-2 font-display text-3xl font-semibold"><History aria-hidden className="size-7 shrink-0" />{t("recent.title")}</h1>
      <p className="mt-2 text-muted-foreground">{t(rememberRecent() ? "recent.remembered" : "recent.private")}</p>
      <Link to="/settings" className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-primary underline underline-offset-4">{t("recent.settings")}</Link>
    </header>
    {tools.length ? <>
      <ul className="grid gap-3 sm:grid-cols-2">{tools.map((tool) => <li key={tool.id} className="flex items-start gap-1 rounded-2xl border bg-card shadow-sm">
        <ToolLink to={tool.route} className="flex h-full min-w-0 flex-1 items-start justify-between gap-3 rounded-2xl p-4 hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary">
          <span><span className="block font-semibold"><ToolText text={tool.name} /></span><span className="mt-1 block text-sm text-muted-foreground">{tool.id === "techvisual" ? t("home.pathLearn") : <ToolText text={tool.description} />}</span></span>
          {tool.id !== "techvisual" && <ArrowRight aria-hidden className="mt-1 size-4 shrink-0" />}
        </ToolLink>
        <button type="button" aria-label={t("recent.remove", { name: tx(tool.name) })} className="m-1 grid size-11 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary" onClick={() => { removeRecent(tool.id); setNotice(t("recent.removed")); }}><Trash2 aria-hidden className="size-4" /></button>
      </li>)}</ul>
      <button type="button" onClick={() => { if (window.confirm(t("recent.confirm"))) { clearRecent(); setNotice(t("recent.cleared")); } }} className="inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary"><Trash2 aria-hidden className="size-4" />{t("recent.clear")}</button>
    </> : <section className="rounded-2xl border border-dashed bg-card p-6">
      <h2 className="text-lg font-semibold">{t("recent.empty")}</h2>
      <p className="mt-2 text-sm text-muted-foreground">{t("recent.start")}</p>
      <Link to="/tools" search={{}} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 py-2 font-semibold text-primary-foreground">{t("nav.browse")}<ArrowRight aria-hidden className="size-4" /></Link>
    </section>}
    <p role="status" className="text-sm text-muted-foreground">{notice}</p>
  </div>;
}
