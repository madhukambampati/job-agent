import { createFileRoute } from "@tanstack/react-router";
import LayoutPdf from "@platform/pdf-tools/layout";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/crop-pdf")({
  component: () => (
    <ToolPage id="crop-pdf">
      <LayoutPdf mode="crop" />
    </ToolPage>
  ),
});
