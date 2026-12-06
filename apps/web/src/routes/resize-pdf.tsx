import { createFileRoute } from "@tanstack/react-router";
import LayoutPdf from "@platform/pdf-tools/layout";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/resize-pdf")({
  component: () => (
    <ToolPage id="resize-pdf">
      <LayoutPdf mode="resize" />
    </ToolPage>
  ),
});
