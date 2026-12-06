import { createFileRoute } from "@tanstack/react-router";
import InspectPdf from "@platform/pdf-tools/inspect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/pdf-fonts")({
  component: () => (
    <ToolPage id="pdf-fonts">
      <InspectPdf mode="fonts" />
    </ToolPage>
  ),
});
