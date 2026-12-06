import { createFileRoute } from "@tanstack/react-router";
import PdfViewer from "@platform/pdf-tools/viewer";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/pdf-viewer")({
  component: () => (
    <ToolPage id="pdf-viewer">
      <PdfViewer />
    </ToolPage>
  ),
});
