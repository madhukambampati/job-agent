import { createFileRoute } from "@tanstack/react-router";
import InspectPdf from "@platform/pdf-tools/inspect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/pdf-attachments")({
  component: () => (
    <ToolPage id="pdf-attachments">
      <InspectPdf mode="attachments" />
    </ToolPage>
  ),
});
