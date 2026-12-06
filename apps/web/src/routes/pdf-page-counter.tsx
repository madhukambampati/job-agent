import { createFileRoute } from "@tanstack/react-router";
import InspectPdf from "@platform/pdf-tools/inspect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/pdf-page-counter")({
  component: () => (
    <ToolPage id="pdf-page-counter">
      <InspectPdf mode="pages" />
    </ToolPage>
  ),
});
