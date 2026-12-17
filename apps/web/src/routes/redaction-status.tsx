import { enabled } from "@platform/core";
import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";
import { useToolText } from "@platform/ui";
import { usePageTitle } from "@/lib/site";
import { useT } from "@/i18n";

export const Route = createFileRoute("/redaction-status")({ component: enabled("redact-pdf") ? () => <Navigate to="/redact-pdf" replace /> : RedactionStatus });

function RedactionStatus() {
  const tx = useToolText();
  const t = useT();
  const title = tx("PDF redaction is temporarily unavailable");
  usePageTitle(title);
  return <article className="mx-auto max-w-2xl px-4 py-10 sm:py-16">
    <div className="space-y-5 rounded-2xl border bg-card p-6 shadow-sm sm:p-9">
      <ShieldAlert aria-hidden className="size-10 text-primary" />
      <h1 className="font-display text-3xl font-semibold tracking-tight">{title}</h1>
      <p>{tx("We are checking that redaction permanently removes text, images, metadata and hidden content. File selection is disabled until independent verification is complete.")}</p>
      <p className="rounded-xl border-s-4 border-warning bg-warning/10 p-4">{tx("Covering text with a box can leave it readable. Keep the original private and use a verified redaction tool before sharing.")}</p>
      <Link to="/tools" className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 font-semibold text-primary-foreground">{t("tools.title")}</Link>
    </div>
  </article>;
}
