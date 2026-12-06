import { createFileRoute } from "@tanstack/react-router";
import LayoutPdf from "@platform/pdf-tools/layout";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/pdf-booklet")({
  component: () => (
    <ToolPage id="pdf-booklet">
      <LayoutPdf mode="booklet" />
    </ToolPage>
  ),
});
