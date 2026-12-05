import { createFileRoute } from "@tanstack/react-router";
import ImagesToPdf from "@platform/pdf-tools/images-to-pdf";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/png-to-pdf")({
  component: () => (
    <ToolPage id="png-to-pdf">
      <ImagesToPdf intro="Choose PNG images or screenshots. Each becomes one page, in the order shown, without any quality loss." />
    </ToolPage>
  ),
});
