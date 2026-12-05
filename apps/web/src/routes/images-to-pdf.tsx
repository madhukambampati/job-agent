import { createFileRoute } from "@tanstack/react-router";
import ImagesToPdf from "@platform/pdf-tools/images-to-pdf";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/images-to-pdf")({
  component: () => (
    <ToolPage id="images-to-pdf">
      <ImagesToPdf />
    </ToolPage>
  ),
});
