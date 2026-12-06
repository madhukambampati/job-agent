import { createFileRoute } from "@tanstack/react-router";
import PdfMetadata from "@platform/pdf-tools/metadata";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/remove-pdf-metadata")({
  component: () => (
    <ToolPage id="remove-pdf-metadata">
      <PdfMetadata />
    </ToolPage>
  ),
});
