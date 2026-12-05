import { createFileRoute } from "@tanstack/react-router";
import TxtToPdf from "@platform/pdf-tools/txt-to-pdf";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/txt-to-pdf")({
  component: () => (
    <ToolPage id="txt-to-pdf">
      <TxtToPdf />
    </ToolPage>
  ),
});
