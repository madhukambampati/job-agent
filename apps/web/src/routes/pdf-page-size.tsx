import { createFileRoute } from "@tanstack/react-router";
import InspectPdf from "@platform/pdf-tools/inspect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/pdf-page-size")({
  component: () => (
    <ToolPage id="pdf-page-size">
      <InspectPdf mode="sizes" />
    </ToolPage>
  ),
});
