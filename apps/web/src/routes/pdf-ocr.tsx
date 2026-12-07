import { createFileRoute } from "@tanstack/react-router";
import PdfOcr from "@platform/private-ai/pdf-ocr";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/pdf-ocr")({
  component: () => (
    <ToolPage id="pdf-ocr">
      <PdfOcr />
    </ToolPage>
  ),
});
