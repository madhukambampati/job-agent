import QuickArt, { hasQuickArt } from "@/components/home/QuickArt";
import { actionIcons } from "@/components/ActionIcon";
import { SafetyNotice } from "./SafetyNotice";
import { useLayoutEffect, useSyncExternalStore, type ReactNode } from "react";
import { isFavourite, recordToolUse, subscribeUsage, toggleFavourite, usageVersion } from "@platform/core";
import { Link } from "@tanstack/react-router";
import { BookOpen, Check, ChevronDown, Globe, Lock, Star, WifiOff } from "lucide-react";
import { Limitations, ToolText, usePreference, useToolText } from "@platform/ui";
import { useT } from "@/i18n";
import { toolById, usePageDescription, usePageTitle } from "@/lib/site";
import { groupOf } from "@/lib/catalog";
import { howToFor } from "@/lib/howto";
import limitations from "virtual:tool-limitations";

/** Optional instructions; preserve an explicit reader preference without pushing the task down. */
function HowTo({ steps }: { steps: string[] }) {
  const t = useT();
  const [open, setOpen] = usePreference("howto.open", "off", ["on", "off"] as const);
  if (!steps.length) return null;
  return (
    <section aria-label={t("howto.title")} className="mb-4 rounded-2xl border bg-card shadow-xs">
      <h2 id="howto-heading" aria-label={t("howto.title")}>
        <button type="button" aria-expanded={open === "on"} aria-controls="howto-steps" onClick={() => setOpen(open === "on" ? "off" : "on")}
          className="flex min-h-11 w-full items-center gap-3 rounded-2xl px-4 py-2 text-start font-sans text-sm font-semibold text-primary hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary">
          <BookOpen aria-hidden className="size-4 shrink-0" />
          {open === "on" ? t("howto.hide") : t("howto.show")}
          <ChevronDown aria-hidden className={`ms-auto size-4 shrink-0 transition-transform ${open === "on" ? "rotate-180" : ""}`} />
        </button>
      </h2>
      {open === "on" && (
        <ol id="howto-steps" className={`grid gap-3 border-t p-3 ${steps.length >= 4 ? "md:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-3"}`}>
          {steps.map((s, i) => (
            <li key={i} className="flex items-start gap-3 rounded-lg bg-background p-3 text-sm">
              <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{i + 1}</span>
              <span className="pt-0.5"><ToolText text={s} /></span>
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
      className="grid size-11 shrink-0 place-items-center rounded-lg border bg-card shadow-sm hover:bg-muted aria-pressed:border-warning/60 focus-visible:outline-2 focus-visible:outline-primary">
      <Star aria-hidden className={`size-5 ${on ? "fill-warning text-foreground" : "text-muted-foreground"}`} />
      <span className="sr-only">{t("fav.label")}</span>
    </button>
  );
}

/** Standard frame for a tool route: breadcrumb, title, promises, how-to steps, the tool, known limitations. */
export function ToolPage({ id, children }: { id: string; children: ReactNode }) {
  const t = useT();
  const tx = useToolText();
  const tool = toolById(id);
  const group = groupOf(tool);
  const Icon = actionIcons[id] ?? group?.icon;
  const localizedInterior = ["scan-document", "sign-pdf", "qr-code-generator", "creator-hub", "emi-calculator", "merge-pdf", "compress-pdf", "watermark-pdf", "image-converter", "invoice-generator", "passport-photo", "signature-resizer", "document-checker", "government-standards", "photo-studio", "asset-library", "design-studio", "video-studio"].includes(tool.variantOf ?? id);
  const parent = tool.variantOf ? toolById(tool.variantOf) : undefined;
  usePageTitle(tx(tool.name));
  usePageDescription(tx(tool.description));
  // Record an opened tool before a quick navigation can unload this page.
  useLayoutEffect(() => recordToolUse(id), [id]);
  const chip = "inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-muted-foreground";
  return (
    <div data-pdf-tool={group?.id === "pdf" || id === "pdf-ocr" ? "" : undefined} className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      {id === "creator-hub" ? <header className="mb-3 flex items-center gap-3">
        <h1 className="flex-1 font-display text-2xl font-semibold tracking-tight"><ToolText text={tool.name}/></h1>
        <span className="hidden text-sm font-medium text-muted-foreground sm:inline">{t("home.localOnly")} · {t("badge.noSignup")}</span>
        <FavouriteButton id={id} name={tx(tool.name)}/>
      </header> : <div className="no-print">
        <nav aria-label={tx("Breadcrumb")} className="mb-3 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground [&_a]:inline-flex [&_a]:min-h-7 [&_a]:items-center">
          <Link to="/" className="hover:text-foreground hover:underline">{t("crumb.home")}</Link>
          <span aria-hidden> › </span>
          {group ? <Link to="/tools" search={{ group: group.id }} className="hover:text-foreground hover:underline">{t(group.title)}</Link> : <Link to="/tools" className="hover:text-foreground hover:underline">{t("tools.title")}</Link>}
          <span aria-hidden> › </span>
          {/* A shortcut page (such as HEIC to JPG) links back to the full tool it presets (QA audit). */}
          {parent && (
            <>
              <Link to={parent.route} className="hover:text-foreground hover:underline"><ToolText text={parent.name} /></Link>
              <span aria-hidden> › </span>
            </>
          )}
          <span aria-current="page" className="font-medium text-foreground"><ToolText text={tool.name} /></span>
        </nav>
        <header className="mb-5">
          <div className="flex items-center gap-3 sm:gap-4">
            {hasQuickArt(id) ? <span aria-hidden className="size-12 shrink-0 sm:size-16"><QuickArt id={id} /></span> :
              Icon && <span aria-hidden className="app-emblem grid size-11 shrink-0 place-items-center rounded-xl sm:size-14"><Icon className="size-6 sm:size-7" /></span>}
            <h1 className="min-w-0 flex-1 font-display text-2xl font-semibold tracking-tight [overflow-wrap:anywhere] sm:text-4xl"><ToolText text={tool.name} /></h1>
            <FavouriteButton id={id} name={tx(tool.name)} />
          </div>
          <p className="mt-2 max-w-3xl text-muted-foreground"><ToolText text={tool.description} /></p>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
            <li className={chip}>{tool.privacy === "local-only" ? <Lock aria-hidden className="size-3.5 shrink-0 text-primary" /> : <Globe aria-hidden className="size-3.5 shrink-0 text-primary" />}{tool.privacy === "local-only" ? t("home.localOnly") : t("home.publicData")}</li>
            {tool.offline && <li className={chip}><WifiOff aria-hidden className="size-3.5 shrink-0 text-primary" />{t("home.offline")}</li>}
            <li className={chip}><Check aria-hidden className="size-3.5 shrink-0 text-primary" />{t("badge.noSignup")}</li>
            <li className={chip}><Check aria-hidden className="size-3.5 shrink-0 text-primary" />{t("badge.noWatermark")}</li>
          </ul>
        </header>
        <SafetyNotice id={id} parent={tool.variantOf} />
        <HowTo steps={howToFor(tool)} />
      </div>}
      {/* Converted controls follow the interface direction; other interiors retain their honest English island. */}
      <div lang={localizedInterior ? undefined : "en"} dir={localizedInterior ? undefined : "ltr"}>{children}</div>
      {id==="creator-hub"&&<div className="mt-6"><HowTo steps={howToFor(tool)} /></div>}
      <div className="no-print"><Limitations items={limitations[tool.id] ?? []} /></div>
    </div>
  );
}
