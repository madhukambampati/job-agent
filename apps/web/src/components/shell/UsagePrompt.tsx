import { useState, useSyncExternalStore } from "react";
import { useRouterState } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { useT } from "@/i18n";
import { needsUsageChoice, setUsageConsent, watchAnalyticsChoice } from "@/lib/analytics-choice";
import { brand } from "@/lib/site";

const action = "min-h-11 min-w-0 rounded-xl border border-primary/40 bg-card px-3 py-2 text-sm font-semibold text-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

// In the normal page flow. Never cover the editor, move focus or block navigation.
export function UsagePrompt() {
  const t = useT();
  const asking = useSyncExternalStore(watchAnalyticsChoice, needsUsageChoice);
  const [failed, setFailed] = useState(false);
  const preferences = useRouterState({ select: s => ["/settings", "/privacy", "/my-data", "/cookies"].includes(s.location.pathname) });
  if (preferences || !asking) return null;
  const choose = (allow: boolean) => {
    if (needsUsageChoice()) setFailed(!setUsageConsent(allow));
  };
  return (
    <section data-testid="usage-prompt" aria-labelledby="usage-prompt-title" className="no-print print:hidden border-b border-primary/20 bg-primary/5">
      <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-3 sm:px-6 md:flex-row md:items-center md:gap-5">
        <div className="min-w-0 flex-1 text-sm leading-5 [overflow-wrap:anywhere]">
          <div className="mb-1 flex items-center gap-2 font-semibold" id="usage-prompt-title">
            <ShieldCheck className="size-4 shrink-0 text-primary" aria-hidden />
            {t("settings.promptTitle", { name: brand.name })}
          </div>
          {t("settings.promptBody")}{" "}
          <a href="/privacy#analytics" target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline underline-offset-2">{t("settings.usagePrivacy")}</a>
        </div>
        {failed ? <p role="status" className="max-w-sm text-sm">{t("settings.usageSaveFailed")}</p> :
          <div className="grid grid-cols-2 gap-2 [overflow-wrap:anywhere] md:max-w-[45%]">
            <button className={action} type="button" onClick={() => choose(true)}>{t("settings.allowCounts")}</button>
            <button className={action} type="button" onClick={() => choose(false)}>{t("settings.declineCounts")}</button>
          </div>}
      </div>
    </section>
  );
}
