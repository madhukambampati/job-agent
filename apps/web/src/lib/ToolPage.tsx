import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { isFavourite, recordToolUse, subscribeUsage, toggleFavourite, usageVersion } from "@platform/core";
import { Link } from "@tanstack/react-router";
import { ChevronDown, Globe, Lock, Star, WifiOff } from "lucide-react";
import { Limitations, usePreference } from "@platform/ui";
import { useT } from "@/i18n";
import { toolById, usePageDescription, usePageTitle } from "@/lib/site";
import { groupOf } from "@/lib/catalog";
import { howToFor } from "@/lib/howto";

/** Numbered "How to use" steps. Open by default; the choice to hide them is remembered (a preference, not personal data). */
function HowTo({ steps }: { steps: string[] }) {
  const t = useT();
  const [open, setOpen] = usePreference("howto.open", "on", ["on", "off"] as const);
  if (!steps.length) return null;
  return (
    <section aria-labelledby="howto-heading" className="mb-6 rounded-2xl border border-primary/20 bg-primary/[0.04] p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 id="howto-heading" className="text-base font-semibold">{t("howto.title")}</h2>
        <button type="button" aria-expanded={open === "on"} aria-controls="howto-steps" onClick={() => setOpen(open === "on" ? "off" : "on")}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-medium text-primary hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-primary">
          {open === "on" ? t("howto.hide") : t("howto.show")}
          <ChevronDown aria-hidden className={`size-4 transition ${open === "on" ? "rotate-180" : ""}`} />
        </button>
      </div>
      {open === "on" && (
        <ol id="howto-steps" lang="en" className={`mt-3 grid gap-3 ${steps.length >= 4 ? "md:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-3"}`}>
          {steps.map((s, i) => (
            <li key={i} className="flex items-start gap-3 rounded-xl bg-card p-3 text-sm shadow-sm">
              <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{i + 1}</span>
              <span className="pt-0.5">{s}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** Star a tool. Favourites are kept on this device; only the tool's id is stored. */
export function FavouriteButton({ id, name }: { id: string; name: string }) {
  const t = useT();
  useSyncExternalStore(subscribeUsage, usageVersion, usageVersion);
  const on = isFavourite(id);
  return (
    <button type="button" aria-pressed={on} onClick={() => toggleFavourite(id)} title={t(on ? "fav.remove" : "fav.add", { name })}
      className="grid size-10 shrink-0 place-items-center rounded-xl border bg-card hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary">
      <Star aria-hidden className={`size-5 ${on ? "fill-amber-400 text-amber-500" : "text-muted-foreground"}`} />
      <span className="sr-only">{t("fav.label")}</span>
    </button>
  );
}

/** Standard frame for a tool route: breadcrumb, title, promises, how-to steps, the tool, known limitations. */
export function ToolPage({ id, children }: { id: string; children: ReactNode }) {
  const t = useT();
  const tool = toolById(id);
  const group = groupOf(tool);
  const parent = tool.variantOf ? toolById(tool.variantOf) : undefined;
  usePageTitle(tool.name);
  usePageDescription(tool.description);
  useEffect(() => recordToolUse(id), [id]);
  const chip = "inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-xs font-medium text-foreground/80";
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="no-print">
        <nav aria-label="Breadcrumb" className="mb-3 text-sm text-muted-foreground">
          <Link to="/" className="hover:text-foreground hover:underline">{t("crumb.home")}</Link>
          <span aria-hidden> › </span>
          {group ? <Link to="/tools" search={{ group: group.id }} className="hover:text-foreground hover:underline">{t(group.title)}</Link> : <Link to="/tools" className="hover:text-foreground hover:underline">{t("tools.title")}</Link>}
          <span aria-hidden> › </span>
          {/* A shortcut page (such as HEIC to JPG) links back to the full tool it presets (QA audit). */}
          {parent && (
            <>
              <Link to={parent.route} lang="en" className="hover:text-foreground hover:underline">{parent.name}</Link>
              <span aria-hidden> › </span>
            </>
          )}
          <span lang="en" aria-current="page" className="text-foreground">{tool.name}</span>
        </nav>
        <header className="mb-5">
          <div className="flex items-start gap-3">
            {group && <span aria-hidden className={`hidden size-12 shrink-0 place-items-center rounded-xl sm:grid ${group.tone}`}><group.icon className="size-6" /></span>}
            <div className="min-w-0 flex-1">
              <h1 lang="en" className="font-display text-3xl font-semibold tracking-tight">{tool.name}</h1>
              <p lang="en" className="mt-1 max-w-3xl text-muted-foreground">{tool.description}</p>
            </div>
            <FavouriteButton id={id} name={tool.name} />
          </div>
          <ul className="mt-3 flex flex-wrap gap-2">
            <li className={chip}>{tool.privacy === "local-only" ? <Lock aria-hidden className="size-3.5 text-primary" /> : <Globe aria-hidden className="size-3.5 text-primary" />}{tool.privacy === "local-only" ? t("home.localOnly") : t("home.publicData")}</li>
            {tool.offline && <li className={chip}><WifiOff aria-hidden className="size-3.5 text-primary" />{t("home.offline")}</li>}
            <li className={chip}>{t("badge.noSignup")}</li>
            <li className={chip}>{t("badge.noWatermark")}</li>
          </ul>
        </header>
        <HowTo steps={howToFor(tool)} />
      </div>
      {/* Tool pages are English for now (D-114): keep them a left-to-right island in RTL languages. */}
      <div lang="en" dir="ltr">{children}</div>
      <div lang="en" dir="ltr" className="no-print"><Limitations items={tool.knownLimitations} /></div>
    </div>
  );
}
