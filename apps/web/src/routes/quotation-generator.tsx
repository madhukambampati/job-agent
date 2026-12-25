import { createFileRoute } from "@tanstack/react-router";
import { useLocale } from "@platform/i18n/react";
import InvoiceGenerator from "@platform/file-center/invoice";
import { useDefaultCurrency } from "@/lib/preferences";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/quotation-generator")({
  component: InvoicePage,
});

function InvoicePage() {
  const defaultCurrency = useDefaultCurrency();
  const { locale } = useLocale();
  return (
    <ToolPage id="quotation-generator">
      <InvoiceGenerator kind="quotation" defaultCurrency={defaultCurrency} locale={locale} />
    </ToolPage>
  );
}
