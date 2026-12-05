import { createFileRoute } from "@tanstack/react-router";
import PdfToImages from "@platform/pdf-tools/pdf-to-images";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/pdf-to-images")({
  component: () => (
    <ToolPage id="pdf-to-images">
      <PdfToImages />
    </ToolPage>
  ),
});
