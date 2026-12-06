import { createFileRoute } from "@tanstack/react-router";
import StampPdf from "@platform/pdf-tools/stamp";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/pdf-header-footer")({
  component: () => (
    <ToolPage id="pdf-header-footer">
      <StampPdf mode="header-footer" />
    </ToolPage>
  ),
});
