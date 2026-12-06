import { createFileRoute } from "@tanstack/react-router";
import LayoutPdf from "@platform/pdf-tools/layout";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/pdf-margins")({
  component: () => (
    <ToolPage id="pdf-margins">
      <LayoutPdf mode="margins" />
    </ToolPage>
  ),
});
