import { createFileRoute } from "@tanstack/react-router";
import InvoiceGenerator from "@platform/file-center/invoice";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/invoice-generator")({
  component: () => (
    <ToolPage id="invoice-generator">
      <InvoiceGenerator />
    </ToolPage>
  ),
});
