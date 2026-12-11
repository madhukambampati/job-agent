import { Candy, ExternalLink, HandHeart } from "lucide-react";
import { useT } from "@/i18n";
import { brand } from "@/lib/site";

const linkClass = "mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-200 px-4 py-2 text-sm font-semibold text-amber-950 shadow-sm hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

export function SupportPrompt() {
  const t = useT();
  return <section aria-labelledby="support-heading" className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5 dark:border-amber-900 dark:bg-amber-950/20">
    <h2 id="support-heading" className="flex items-center gap-2 text-lg font-semibold"><Candy aria-hidden className="size-5 shrink-0" />{t("support.title")}</h2>
    <p className="mt-2 text-sm text-muted-foreground">{t("support.body")}</p>
    <a href={brand.ownerXUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>{t("support.cta")}<ExternalLink aria-hidden className="size-4 shrink-0" /></a>
  </section>;
}

export function SponsorSlot() {
  const t = useT();
  return <section aria-labelledby="sponsor-heading" className="rounded-2xl border border-dashed bg-card p-5">
    <h2 id="sponsor-heading" className="flex items-center gap-2 text-lg font-semibold"><HandHeart aria-hidden className="size-5 shrink-0" />{t("sponsor.heading")}</h2>
    <p className="mt-3 font-semibold">{t("sponsor.open")}</p>
    <p className="mt-1 text-sm text-muted-foreground">{t("sponsor.body")}</p>
    <a href={brand.ownerXUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>{t("sponsor.cta")}<ExternalLink aria-hidden className="size-4 shrink-0" /></a>
  </section>;
}
