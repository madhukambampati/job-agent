import { createFileRoute } from "@tanstack/react-router";
import ExtractPdfImages from "@platform/pdf-tools/extract-images";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/extract-pdf-images")({
  component: () => (
    <ToolPage id="extract-pdf-images">
      <ExtractPdfImages />
    </ToolPage>
  ),
});
