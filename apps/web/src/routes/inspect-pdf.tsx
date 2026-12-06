import { createFileRoute } from "@tanstack/react-router";
import InspectPdf from "@platform/pdf-tools/inspect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/inspect-pdf")({
  component: () => (
    <ToolPage id="inspect-pdf">
      <InspectPdf />
    </ToolPage>
  ),
});
