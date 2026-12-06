import { createFileRoute } from "@tanstack/react-router";
import LayoutPdf from "@platform/pdf-tools/layout";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/n-up-pdf")({
  component: () => (
    <ToolPage id="n-up-pdf">
      <LayoutPdf mode="n-up" />
    </ToolPage>
  ),
});
