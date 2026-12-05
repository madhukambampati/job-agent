import { createFileRoute } from "@tanstack/react-router";
import ImagesToPdf from "@platform/pdf-tools/images-to-pdf";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/jpg-to-pdf")({
  component: () => (
    <ToolPage id="jpg-to-pdf">
      <ImagesToPdf intro="Choose JPG photos or scans. Each becomes one page, in the order shown, without any quality loss." />
    </ToolPage>
  ),
});
