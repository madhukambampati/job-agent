import { createFileRoute } from "@tanstack/react-router";
import ImagesToPdf from "@platform/pdf-tools/images-to-pdf";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/heic-to-pdf")({
  component: () => (
    <ToolPage id="heic-to-pdf">
      <ImagesToPdf intro="Choose iPhone HEIC photos. Each becomes one page, in the order shown." />
    </ToolPage>
  ),
});
