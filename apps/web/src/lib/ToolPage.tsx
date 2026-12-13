import { safeguard } from "./safeguards";
import { useLayoutEffect, useSyncExternalStore, type ReactNode } from "react";
import { isFavourite, recordToolUse, subscribeUsage, toggleFavourite, usageVersion } from "@platform/core";
import { Link } from "@tanstack/react-router";
import { ChevronDown, Globe, Lock, Star, WifiOff } from "lucide-react";
import { Limitations, ToolText, usePreference, useToolText } from "@platform/ui";
import { useT } from "@/i18n";
import { toolById, usePageDescription, usePageTitle } from "@/lib/site";
import { groupOf } from "@/lib/catalog";
import { howToFor } from "@/lib/howto";

/** Optional instructions; preserve an explicit reader preference without pushing the task down. */
function HowTo({ steps }: { steps: string[] }) {
  const t = useT();
  const [open, setOpen] = usePreference("howto.open", "off", ["on", "off"] as const);
  if (!steps.length) return null;
  return (
    <section aria-labelledby="howto-heading" className="mb-6 rounded-2xl border border-primary/20 bg-primary/[0.04] p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 id="howto-heading" className="text-base font-semibold">{t("howto.title")}</h2>
        <button type="button" aria-expanded={open === "on"} aria-controls="howto-steps" onClick={() => setOpen(open === "on" ? "off" : "on")}
          className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 py-1 text-sm font-medium text-primary hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-primary">
          {open === "on" ? t("howto.hide") : t("howto.show")}
          <ChevronDown aria-hidden className={`size-4 transition ${open === "on" ? "rotate-180" : ""}`} />
        </button>
      </div>
      {open === "on" && (
        <ol id="howto-steps" className={`mt-3 grid gap-3 ${steps.length >= 4 ? "md:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-3"}`}>
          {steps.map((s, i) => (
            <li key={i} className="flex items-start gap-3 rounded-xl bg-card p-3 text-sm shadow-sm">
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
      className="grid size-10 shrink-0 place-items-center rounded-xl border bg-card hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary">
      <Star aria-hidden className={`size-5 ${on ? "fill-amber-400 text-amber-500" : "text-muted-foreground"}`} />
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
  const notice = safeguard(id, tool.variantOf);
  const localizedInterior = ["scan-document", "sign-pdf", "qr-code-generator", "creator-hub", "emi-calculator", "merge-pdf", "compress-pdf", "image-converter", "invoice-generator", "passport-photo", "signature-resizer", "document-checker", "government-standards", "photo-studio", "asset-library", "design-studio", "video-studio"].includes(tool.variantOf ?? id);
  const parent = tool.variantOf ? toolById(tool.variantOf) : undefined;
  usePageTitle(tx(tool.name));
  usePageDescription(tx(tool.description));
  // Record an opened tool before a quick navigation can unload this page.
  useLayoutEffect(() => recordToolUse(id), [id]);
  const chip = "inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-xs font-medium text-foreground/80";
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      {id === "creator-hub" ? <header className="mb-3 flex items-center gap-3">
        <h1 className="flex-1 font-display text-2xl font-semibold tracking-tight"><ToolText text={tool.name}/></h1>
        <span className="hidden text-sm font-medium text-muted-foreground sm:inline">{t("home.localOnly")} · {t("badge.noSignup")}</span>
        <FavouriteButton id={id} name={tx(tool.name)}/>
      </header> : <div className="no-print">
        <nav aria-label="Breadcrumb" className="mb-3 text-sm text-muted-foreground">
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
          <span aria-current="page" className="text-foreground"><ToolText text={tool.name} /></span>
        </nav>
        <header className="mb-5">
          <div className="flex items-start gap-3">
            {group && <span aria-hidden className={`hidden size-12 shrink-0 place-items-center rounded-xl sm:grid ${group.tone}`}><group.icon className="size-6" /></span>}
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-3xl font-semibold tracking-tight"><ToolText text={tool.name} /></h1>
              <p className="mt-1 max-w-3xl text-muted-foreground"><ToolText text={tool.description} /></p>
            </div>
            <FavouriteButton id={id} name={tx(tool.name)} />
          </div>
          <ul className="mt-3 flex flex-wrap gap-2">
            <li className={chip}>{tool.privacy === "local-only" ? <Lock aria-hidden className="size-3.5 text-primary" /> : <Globe aria-hidden className="size-3.5 text-primary" />}{tool.privacy === "local-only" ? t("home.localOnly") : t("home.publicData")}</li>
            {tool.offline && <li className={chip}><WifiOff aria-hidden className="size-3.5 text-primary" />{t("home.offline")}</li>}
            <li className={chip}>{t("badge.noSignup")}</li>
            <li className={chip}>{t("badge.noWatermark")}</li>
          </ul>
        </header>
        <HowTo steps={howToFor(tool)} />
      </div>}
      {notice && <p role="note" data-safeguard className="no-print mb-4 max-w-4xl rounded-xl border-s-4 border-primary bg-accent px-4 py-3 text-sm leading-relaxed text-accent-foreground">
        <ToolText text={notice} />
      </p>}
      {/* Converted controls follow the interface direction; other interiors retain their honest English island. */}
      <div lang={localizedInterior ? undefined : "en"} dir={localizedInterior ? undefined : "ltr"}>{children}</div>
      {id==="creator-hub"&&<div className="mt-6"><HowTo steps={howToFor(tool)} /></div>}
      <div className="no-print"><Limitations items={tool.knownLimitations} /></div>
    </div>
  );
}
