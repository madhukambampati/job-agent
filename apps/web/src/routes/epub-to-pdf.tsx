import { createFileRoute } from "@tanstack/react-router";
import Tool from "@platform/pdf-tools/file-to-pdf";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/epub-to-pdf")({
  component: () => (
    <ToolPage id="epub-to-pdf">
      <Tool kind="epub" />
    </ToolPage>
  ),
});
