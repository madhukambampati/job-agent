import { createFileRoute } from "@tanstack/react-router";
import Tool from "@platform/pdf-tools/file-to-pdf";
import { ToolPage } from "@/lib/ToolPage";

export const Route = createFileRoute("/cbz-to-pdf")({
  component: () => (
    <ToolPage id="cbz-to-pdf">
      <Tool kind="comic" />
    </ToolPage>
  ),
});
