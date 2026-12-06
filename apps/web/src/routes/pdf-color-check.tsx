import { createFileRoute } from "@tanstack/react-router";
import InspectPdf from "@platform/pdf-tools/inspect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/pdf-color-check")({
  component: () => (
    <ToolPage id="pdf-color-check">
      <InspectPdf mode="colors" />
    </ToolPage>
  ),
});
