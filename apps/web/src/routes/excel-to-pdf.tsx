import { createFileRoute } from "@tanstack/react-router";
import Tool from "@platform/pdf-tools/file-to-pdf";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/excel-to-pdf")({
  component: () => (
    <ToolPage id="excel-to-pdf">
      <Tool kind="sheet" />
    </ToolPage>
  ),
});
