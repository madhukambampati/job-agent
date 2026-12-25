import { createFileRoute } from "@tanstack/react-router";
import Tool from "@platform/pdf-tools/file-to-pdf";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/file-to-pdf")({
  component: () => (
    <ToolPage id="file-to-pdf">
      <Tool />
    </ToolPage>
  ),
});
