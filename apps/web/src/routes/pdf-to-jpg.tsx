import { createFileRoute } from "@tanstack/react-router";
import PdfToImages from "@platform/pdf-tools/pdf-to-images";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/pdf-to-jpg")({
  component: () => (
    <ToolPage id="pdf-to-jpg">
      <PdfToImages defaultFormat="image/jpeg" />
    </ToolPage>
  ),
});
