import { createFileRoute } from "@tanstack/react-router";
import InvoiceGenerator from "@platform/file-center/invoice";
import { useDefaultCurrency } from "@/lib/preferences";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/invoice-generator")({
  component: InvoicePage,
});

function InvoicePage() {
  const defaultCurrency = useDefaultCurrency();
  return (
    <ToolPage id="invoice-generator">
      <InvoiceGenerator defaultCurrency={defaultCurrency} />
    </ToolPage>
  );
}
