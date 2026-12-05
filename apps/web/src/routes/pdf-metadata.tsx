import { createFileRoute } from "@tanstack/react-router";
import PdfMetadata from "@platform/pdf-tools/metadata";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/pdf-metadata")({
  component: () => (
    <ToolPage id="pdf-metadata">
      <PdfMetadata />
    </ToolPage>
  ),
});
