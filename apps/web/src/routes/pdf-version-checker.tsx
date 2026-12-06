import { createFileRoute } from "@tanstack/react-router";
import InspectPdf from "@platform/pdf-tools/inspect";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/pdf-version-checker")({
  component: () => (
    <ToolPage id="pdf-version-checker">
      <InspectPdf mode="version" />
    </ToolPage>
  ),
});
