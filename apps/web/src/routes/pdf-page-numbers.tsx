import { createFileRoute } from "@tanstack/react-router";
import PdfPageNumbers from "@platform/pdf-tools/page-numbers";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/pdf-page-numbers")({
  component: () => (
    <ToolPage id="pdf-page-numbers">
      <PdfPageNumbers />
    </ToolPage>
  ),
});
