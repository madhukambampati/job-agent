import { trackCoffeeClick } from "@platform/core";
import { Coffee, ExternalLink, Layers } from "lucide-react";
import { useT } from "@/i18n";
import { brand } from "@/lib/site";

const supportLinkClass = "mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

export function SupportPrompt() {
  const t = useT();
  return <section aria-labelledby="support-heading" className="relative overflow-hidden rounded-2xl border bg-card p-5 shadow-sm before:absolute before:inset-y-5 before:start-0 before:w-1 before:rounded-full before:bg-primary sm:p-6">
    <h2 id="support-heading" className="flex items-center gap-3 text-lg font-semibold"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Coffee aria-hidden className="size-5" /></span>{t("support.title")}</h2>
    <p className="mt-2 text-sm text-muted-foreground">{t("support.body")}</p>
    <a href={brand.supportUrl} onClick={event => trackCoffeeClick(event.nativeEvent)} target="_blank" rel="noopener noreferrer" className={supportLinkClass}>{t("support.cta")}<ExternalLink aria-hidden className="size-4 shrink-0" /></a>
  </section>;
}

export function SponsorSlot() {
  const t = useT();
  return <section aria-labelledby="sponsor-heading" className="rounded-2xl border bg-muted/30 p-5 sm:p-6">
    <h2 id="sponsor-heading" className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground"><Layers aria-hidden className="size-4 shrink-0" />{t("sponsor.heading")}</h2>
    <p className="mt-3 font-display text-xl font-semibold">{t("sponsor.open")}</p>
    <p className="mt-1 text-sm text-muted-foreground">{t("sponsor.body")}</p>
    <a href={brand.ownerXUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-11 items-center gap-2 rounded text-sm font-semibold text-primary underline decoration-primary/30 underline-offset-4 hover:decoration-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">{t("sponsor.cta")}<ExternalLink aria-hidden className="size-4 shrink-0" /></a>
  </section>;
}
