import { createFileRoute } from "@tanstack/react-router";
import InspectPdf from "@platform/pdf-tools/inspect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/pdf-size-analyzer")({
  component: () => (
    <ToolPage id="pdf-size-analyzer">
      <InspectPdf mode="size" />
    </ToolPage>
  ),
});
