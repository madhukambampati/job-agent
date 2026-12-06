import { createFileRoute } from "@tanstack/react-router";
import StampPdf from "@platform/pdf-tools/stamp";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/watermark-pdf")({
  component: () => (
    <ToolPage id="watermark-pdf">
      <StampPdf mode="watermark" />
    </ToolPage>
  ),
});
