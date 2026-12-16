import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronDown, CircleHelp } from "lucide-react";
import { useSourceText } from "@platform/i18n/react";
import { InfoPageHeader } from "@/components/InfoPageHeader";
import { isLoaded, useLocale, useT } from "@/i18n";
import { brand, usePageDescription, usePageTitle } from "@/lib/site";

export const Route = createFileRoute("/help")({
  component: Help,
});

// Keep stable IDs, open sections and link destinations when the language changes.
const GUIDES = ["start", "upload", "account", "saving", "offline", "passport", "pdf", "soon", "language"] as const;
const linkClass = "inline-flex min-h-10 items-center font-medium text-primary underline underline-offset-4";

function GuideActions({ id }: { id: typeof GUIDES[number] }) {
  const t = useT();
  const text = useSourceText();
  switch (id) {
    case "start":
      return (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {t("help.shortcuts")}
            {["Ctrl+K", "⌘+K", "/"].map(key => (
              <kbd key={key} dir="ltr" className="rounded border bg-muted px-1.5 py-0.5">{key}</kbd>
            ))}
          </div>
          <Link to="/tools" className={linkClass}>{t("nav.allTools")}</Link>
        </>
      );
    case "upload":
      return <Link to="/privacy" className={linkClass}>{t("footer.trust")}</Link>;
    case "saving":
      return <Link to="/settings" className={linkClass}>{t("nav.settings")}</Link>;
    case "offline":
      return <Link to="/settings" hash="offline-heading" className={linkClass}>{t("offline.title")}</Link>;
    case "pdf":
      return (
        <div className="flex flex-wrap gap-x-5">
          <Link to="/unlock-pdf" className={linkClass}>{text("Unlock PDF")}</Link>
          <Link to="/compress-pdf" className={linkClass}>{text("Compress PDF")}</Link>
        </div>
      );
    default:
      return null;
  }
}

function Help() {
  const t = useT();
  const { locale } = useLocale();
  const language = isLoaded(locale) ? locale : "en";
  usePageTitle(t("help.title"));
  usePageDescription(t("help.intro"));
  return (
    <div lang={language} dir={language === "ar" ? "rtl" : "ltr"} className="mx-auto max-w-4xl space-y-6 px-4 py-6 [overflow-wrap:anywhere] sm:px-6 sm:py-10">
      <InfoPageHeader icon={CircleHelp} title={t("help.title")} intro={t("help.intro")}>
        {language !== "en" && <p role="note" className="rounded-xl border-s-4 border-warning bg-card p-4 text-sm leading-relaxed text-muted-foreground">{t("help.draft")}</p>}
      </InfoPageHeader>
      <div className="divide-y rounded-2xl border bg-card px-4 shadow-sm sm:px-6">
        {GUIDES.map(id => (
          <details key={id} id={id} className="group">
            <summary className="cursor-pointer list-none rounded-lg py-4 font-semibold hover:text-primary marker:hidden group-open:text-primary">
              <span className="flex items-center justify-between gap-3">
                {t(`help.${id}.question`)}
                <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-primary">
                  <ChevronDown className="size-4 group-open:rotate-180 transition" />
                </span>
              </span>
            </summary>
            <div className="max-w-2xl space-y-2 pb-4 leading-relaxed text-muted-foreground">
              <p>{t(`help.${id}.answer`, { name: brand.name })}</p>
              <GuideActions id={id} />
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
