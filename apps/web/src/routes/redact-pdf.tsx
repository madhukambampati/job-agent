import { createFileRoute } from "@tanstack/react-router";
import RedactPdf from "@platform/pdf-tools/redact";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/redact-pdf")({
  component: () => (
    <ToolPage id="redact-pdf">
      <RedactPdf />
    </ToolPage>
  ),
});
